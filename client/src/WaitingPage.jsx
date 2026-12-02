import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// ask the server every 3 seconds, the same rhythm as the worker (so the status never lags more than one check)
const POLL_INTERVAL_MS = 3000;

// Turns the scan's status into a short sentence for the user (queued, running, and so on).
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
// onSessionEnded: called if the login has run out.
export default function WaitingPage({ scanId, onComplete, onBack, onSessionEnded }) {
    const [scan, setScan] = useState(null); // the latest status from the server
    const [problem, setProblem] = useState(''); // a note for when the server cannot be reached

    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current.focus();
    }, []);

    // This effect starts the polling when the screen appears and stops it when the screen goes away. Remember:
    // without the cleanup, the checks would keep running in the background.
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
                    // passes the scan on, so App knows if it was a rescan (that decides report or comparison)
                    onComplete(data.scan);
                    return; // finished, so no more checks
                }
                if (data.scan.status === 'failed') {
                    return; // the error message shows below, no more checks
                }
            } catch (err) {
                if (stopped) return;
                if (err.status === 401) {
                    onSessionEnded(); // the login ran out, so back to the login screen
                    return;
                }
                if (err.status === 404) {
                    setProblem(err.message);
                    return; // the scan does not exist (or is not theirs), so no point asking again
                }
                // Any other error is probably a short network problem. Keep trying.
                setProblem('We are having trouble reaching the server. We will keep trying.');
            }

            // Wait for each answer before scheduling the next check,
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
                    {/* errorMessage was written for users by the server, for example The page took too long to load.
                        So it is safe to show as it is. */}
                    <p className="error" role="alert">
                        {scan.errorMessage || 'Something went wrong with this scan.'}
                    </p>
                    <button type="button" onClick={onBack}>
                        Try another address
                    </button>
                </div>
            ) : (
                // role="status" makes a screen reader read out each new message politely, without cutting in
                <div className="card" role="status">
                    <p>{statusMessage(scan)}</p>
                    {problem && <p className="hint">{problem}</p>}
                </div>
            )}
        </div>
    );
}
