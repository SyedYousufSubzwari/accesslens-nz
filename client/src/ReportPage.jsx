import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import ProblemCard from './ProblemCard.jsx';

// The order the groups appear in, and a short line under each heading.
const GROUP_ORDER = ['first', 'next', 'later'];
const GROUP_INTRO = {
    first: 'These are the biggest problems. Start here.',
    next: 'Fix these once the first group is done.',
    later: 'These are smaller problems. Fix them when you have time.',
};

// The choices in the "which builder" picker. The value matches the keys in builderNotes.
const BUILDERS = [
    { value: 'general', label: 'Not sure, or something else' },
    { value: 'wix', label: 'Wix' },
    { value: 'squarespace', label: 'Squarespace' },
    { value: 'wordpress', label: 'WordPress' },
];

// Loads and shows the finished report for one scan.
// onRescan is called with the new scan's ID after the user asks to scan the page again.
export default function ReportPage({ scanId, onNewScan, onRescan, onSessionEnded }) {
    const [report, setReport] = useState(null); // null until the report arrives
    const [error, setError] = useState('');
    const [builder, setBuilder] = useState('general'); // changes which fix steps we show
    const [rescanBusy, setRescanBusy] = useState(false);
    const [rescanError, setRescanError] = useState('');

    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current.focus();
    }, []);

    // Fetch the report once, when the screen appears.
    useEffect(() => {
        let stopped = false; // protects us if the screen goes away before the answer arrives

        api
        .getReport(scanId)
        .then((data) => {
            if (!stopped) setReport(data.report);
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

    // Starts a rescan of this page. This scan becomes the baseline we compare against.
    async function handleRescan() {
        setRescanError('');
        setRescanBusy(true);
        try {
        const data = await api.rescan(scanId);
        onRescan(data.scan.id); // the screen changes to the waiting page
        } catch (err) {
        setRescanError(err.message); // for example the 10 scans an hour limit
        setRescanBusy(false);
        }
    }

    return (
        <div>
        {/* The heading is always on the page, so focus has somewhere to go while we load. */}
        <h1 ref={headingRef} tabIndex={-1}>
            Your report
        </h1>

        {error && (
            <div>
            <p className="error" role="alert">
                {error}
            </p>
            <button type="button" onClick={onNewScan}>
                Scan another page
            </button>
            </div>
        )}

        {!report && !error && <p role="status">Loading your report...</p>}

        {report && (
            <>
            <p>
                Page: <span className="url-text">{report.url}</span>
            </p>

            {/* The summary. A page with no problems gets its own message, with a reminder about the limits. */}
            {report.counts.total === 0 ? (
                <p className="card">
                The automated tests found no problems on this page. That does not mean the page is fully
                accessible, because tests cannot judge everything.
                </p>
            ) : (
                <div className="card">
                <p>
                    We found {report.counts.total} kinds of problem on this page. They show up in{' '}
                    {report.totalAffected} places.
                </p>
                <p>
                    Fix first: {report.counts.first}. Fix next: {report.counts.next}. Fix later:{' '}
                    {report.counts.later}.
                </p>
                </div>
            )}

            {/* Items the computer could not decide on. The server writes this note, or sends null. */}
            {report.humanCheckNote && <p className="card">{report.humanCheckNote}</p>}

            {report.counts.total > 0 && (
                <div className="field">
                <label htmlFor="builder">Which website builder do you use?</label>
                <select id="builder" value={builder} onChange={(e) => setBuilder(e.target.value)}>
                    {BUILDERS.map((b) => (
                    <option key={b.value} value={b.value}>
                        {b.label}
                    </option>
                    ))}
                </select>
                <p className="hint">We will show the steps for your builder where we have them.</p>
                </div>
            )}

            {/* One section per group. A group with no problems is skipped. */}
            {GROUP_ORDER.map((band) => {
                const group = report.groups[band];
                if (group.items.length === 0) return null;
                return (
                <section key={band} className="report-group">
                    <h2>
                    {group.label} ({group.items.length})
                    </h2>
                    <p className="report-group-intro">{GROUP_INTRO[band]}</p>
                    {group.items.map((item) => (
                    <ProblemCard key={item.id} item={item} band={band} builder={builder} />
                    ))}
                </section>
                );
            })}

            <p className="hint">
                Checked with axe-core {report.engineVersion}. Automated tests cannot find every problem, so
                treat this report as a starting point.
            </p>

            <section className="report-group">
                <h2>What next?</h2>
                <p>Made some changes? Scan the page again to see what you fixed.</p>

                {rescanError && (
                <p className="error" role="alert">
                    {rescanError}
                </p>
                )}

                <div className="button-row">
                <button type="button" onClick={handleRescan} disabled={rescanBusy}>
                    {rescanBusy ? 'Please wait...' : 'Scan this page again'}
                </button>
                {/* A normal link. The server sends the file as a download, and the login cookie goes with it. */}
                <a className="button secondary" href={`/api/scans/${scanId}/report.csv`}>
                    Download as a spreadsheet (CSV)
                </a>
                <button type="button" className="secondary" onClick={onNewScan}>
                    Scan another page
                </button>
                </div>
            </section>
            </>
        )}
        </div>
    );
}