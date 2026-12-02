import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

// The screen where the user types the address of the page they want to check.
// onSubmitted comes from App. It gets called with the new scan's ID once the server has queued the scan.
export default function SubmitPage({ onSubmitted }) {
    const [url, setUrl] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    // When a new screen appears, move keyboard focus to its main heading.
    // Screen reader users then hear that the page has changed. Without this they would not know, because the page
    // never really reloads.
    const headingRef = useRef(null);
    useEffect(() => {
        headingRef.current.focus();
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setBusy(true);

        // Be kind to people who type mysite.co.nz without the https:// part.
        let address = url.trim();
        if (!/^https?:\/\//i.test(address)) {
            address = 'https://' + address;
        }

        try {
            const data = await api.submitScan(address);
            onSubmitted(data.scan.id); // the screen changes, so there is no need to reset busy
        } catch (err) {
            // The server explains the problem, for example a blocked address or the 10 scans an hour limit. Just show
            // its message.
            setError(err.message);
            setBusy(false);
        }
    }

    return (
        <div>
            {/* tabIndex={-1} lets the code move focus here, but keeps the heading out of the normal Tab order */}
            <h1 ref={headingRef} tabIndex={-1}>
                Check a web page
            </h1>
            <p>
                Type the address of the page you want to check. We will list the problems and tell you which to fix
                first.
            </p>

            <form onSubmit={handleSubmit} className="card">
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}

                <div className="field">
                    <label htmlFor="url">Your website address</label>
                    <input
                        id="url"
                        type="text"
                        inputMode="url" /* shows a keyboard with / and .co on phones */
                        autoComplete="url"
                        required
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        aria-describedby="url-hint"
                    />
                    <p id="url-hint" className="hint">
                        For example, https://www.yourbusiness.co.nz. One scan checks one page, and we can only scan
                        pages that anyone on the internet can open.
                    </p>
                </div>

                <button type="submit" disabled={busy}>
                    {busy ? 'Please wait...' : 'Start the scan'}
                </button>
            </form>
        </div>
    );
}
