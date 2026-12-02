import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// The three lists, fixed first so the user sees their progress before what is left.
const GROUPS = [
    { key: 'fixed', intro: 'These problems are gone.' },
    { key: 'remaining', intro: 'These are still on the page.' },
    { key: 'new', intro: 'These were not there last time.' },
];

function places(n) {
    return n === 1 ? '1 place' : `${n} places`;
}

// One sentence about the change in the total number of places with problems. Negative means fewer than before, which
// is good.
function changeText(change) {
    if (change < 0) return `${places(Math.abs(change))} fewer than last time.`;
    if (change > 0) return `${places(change)} more than last time.`;
    return 'No change from last time.';
}

// The line under each problem name, which depends on the list it is in.
function detailText(groupKey, item) {
    if (groupKey === 'fixed') return `It was in ${places(item.beforeCount)}.`;
    if (groupKey === 'new') return `Now in ${places(item.afterCount)}.`;
    return `It was in ${places(item.beforeCount)}. Now it is in ${places(item.afterCount)}.`;
}

// Shows what changed between a scan and the rescan of the same page. The server works it all out, this screen only
// shows it.
export default function ComparisonPage({ scanId, onViewReport, onNewScan, onSessionEnded }) {
    const [comparison, setComparison] = useState(null);
    const [error, setError] = useState('');

    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current.focus();
    }, []);

    useEffect(() => {
        let stopped = false;

        api.getComparison(scanId)
            .then((data) => {
                if (!stopped) setComparison(data.comparison);
            })
            .catch((err) => {
                if (stopped) return;
                if (err.status === 401) onSessionEnded();
                else setError(err.message);
            });

        return () => {
            stopped = true;
        };
    }, [scanId]);

    return (
        <div>
            <h1 ref={headingRef} tabIndex={-1}>
                Your scan compared
            </h1>

            {error && (
                <p className="error" role="alert">
                    {error}
                </p>
            )}

            {!comparison && !error && <p role="status">Loading the comparison...</p>}

            {comparison && (
                <>
                    <p>
                        Page: <span className="url-text">{comparison.url}</span>
                    </p>

                    <div className="card">
                        <p>
                            Last scan: {places(comparison.totals.before ?? 0)} with problems. This scan:{' '}
                            {places(comparison.totals.after ?? 0)}.
                        </p>
                        <p>{changeText(comparison.totals.change)}</p>
                    </div>

                    {/* A page that was clean both times has nothing to list. */}
                    {comparison.counts.fixed + comparison.counts.remaining + comparison.counts.new === 0 && (
                        <p>The automated tests found no problems this time or last time.</p>
                    )}

                    {GROUPS.map(({ key, intro }) => {
                        const group = comparison.groups[key];
                        if (group.items.length === 0) return null;
                        return (
                            <section key={key} className="report-group">
                                <h2>
                                    {group.label} ({group.items.length})
                                </h2>
                                <p className="report-group-intro">{intro}</p>
                                <ul className="compare-list">
                                    {group.items.map((item) => (
                                        <li key={item.ruleId}>
                                            <strong>{item.title}</strong>
                                            <br />
                                            {detailText(key, item)}
                                            <span className="selector">Rule: {item.ruleId}</span>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}

                    <div className="button-row">
                        <button type="button" onClick={onViewReport}>
                            See the full report
                        </button>
                        <button type="button" className="secondary" onClick={onNewScan}>
                            Scan another page
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
