import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const POLL_INTERVAL_MS = 3000; // ask the server every 3 seconds, the same as the worker's rhythm

// Turns the scan's status into a short sentence for the user.
function statusMessage(scan) {
    if (!scan) return 'Starting your scan...';
    if (scan.status === 'queued') {
        if (scan.aheadOfYou > 0) {
        const word = scan.aheadOfYou === 1 ? 'scan is' : 'scans are';
        return `Your scan is in the queue. ${scan.aheadOfYou} ${word} ahead of you.`;
        }
        return 'Your scan is next in the queue.';
    }
    return 'Scanning your page now. This can take a minute or more.';
}

// Shows progress while the scan runs.
// onComplete: called when the scan finishes. onBack: back to the submit screen.
// onSessionEnded: called if the login has expired.
export default function WaitingPage({ scanId, onComplete, onBack, onSessionEnded }) {
    const [scan, setScan] = useState(null); // the latest status from the server
    const [problem, setProblem] = useState(''); // a note when we cannot reach the server

    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current.focus();
    }, []);

    // This effect starts the polling when the screen appears, and stops it when the screen goes away.
    useEffect(() => {
        let stopped = false; // set to true when the screen goes away
        let timer = null;

        async function check() {
        try {
            const data = await api.getScan(scanId);
            if (stopped) return;
            setScan(data.scan);
            setProblem('');

            if (data.scan.status === 'complete') {
            onComplete(data.scan); // passes the scan on, so App knows if it was a rescan
            return; // finished, so no more checks
            }
            if (data.scan.status === 'failed') {
            return; // we show the error message below, no more checks
            }
        } catch (err) {
            if (stopped) return;
            if (err.status === 401) {
            onSessionEnded(); // the login ran out, so go back to the login screen
            return;
            }
            if (err.status === 404) {
            setProblem(err.message);
            return; // the scan does not exist, so there is no point asking again
            }
            // Any other error is probably a brief network problem. We keep trying.
            setProblem('We are having trouble reaching the server. We will keep trying.');
        }

        // We wait for each answer before scheduling the next check,
        // so two checks can never overlap even if the server is slow.
        timer = setTimeout(check, POLL_INTERVAL_MS);
        }

        check();

        // Cleanup: runs when the screen goes away. It stops any check still waiting to happen.
        return () => {
        stopped = true;
        clearTimeout(timer);
        };
    }, [scanId]);

    const failed = scan && scan.status === 'failed';

    return (
        <div>
        <h1 ref={headingRef} tabIndex={-1}>
            {failed ? 'The scan did not finish' : 'Scanning your page'}
        </h1>

        {scan && (
            <p>
            Page: <span className="url-text">{scan.url}</span>
            </p>
        )}

        {failed ? (
            <div>
            {/* errorMessage was written for users by the server, for example "The page took too long to load." */}
            <p className="error" role="alert">
                {scan.errorMessage || 'Something went wrong with this scan.'}
            </p>
            <button type="button" onClick={onBack}>
                Try another address
            </button>
            </div>
        ) : (
            // role="status" makes a screen reader read out each new message politely
            <div className="card" role="status">
            <p>{statusMessage(scan)}</p>
            {problem && <p className="hint">{problem}</p>}
            </div>
        )}
        </div>
    );
}