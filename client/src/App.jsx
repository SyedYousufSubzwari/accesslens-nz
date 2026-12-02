import { useEffect, useState } from 'react';
import { api } from './api.js';
import AuthForm from './AuthForm.jsx';
import SubmitPage from './SubmitPage.jsx';
import WaitingPage from './WaitingPage.jsx';
import ReportPage from './ReportPage.jsx';
import ComparisonPage from './ComparisonPage.jsx';

export default function App() {
    // undefined means still asking the server, null means signed out, an object means signed in
    const [user, setUser] = useState(undefined);
    // Which screen to show once signed in: 'submit', 'waiting', 'report' or 'comparison'. No router, I just swap
    // screens with this.
    const [screen, setScreen] = useState('submit');
    // The ID of the scan being waited for or shown
    const [scanId, setScanId] = useState(null);

    useEffect(() => {
        api.me()
            .then((data) => setUser(data.user))
            .catch(() => setUser(null));
    }, []);

    // Clears the signed in state and goes back to the first screen.
    function endSession() {
        setUser(null);
        setScreen('submit');
        setScanId(null);
    }

    async function handleLogout() {
        try {
            await api.logout();
        } catch {
            // Even if this fails the signed out screen is shown. The session ends on its own after 24 hours anyway.
        }
        endSession();
    }

    // Used by both the submit screen and the scan again button on the report.
    function showWaiting(id) {
        setScanId(id);
        setScreen('waiting');
    }

    if (user === undefined) {
        return (
            <main className="container">
                <p>Loading...</p>
            </main>
        );
    }

    return (
        <>
            <header className="site-header">
                <div className="container header-row">
                    <div>
                        <span className="site-name">AccessLens NZ</span>
                        <span className="site-tagline">Accessibility checks for New Zealand small businesses</span>
                    </div>
                    {/* The Log out button only shows when someone is signed in */}
                    {user && (
                        <button type="button" className="secondary" onClick={handleLogout}>
                            Log out
                        </button>
                    )}
                </div>
            </header>

            <main className="container">
                {!user && <AuthForm onSignedIn={setUser} />}

                {user && screen === 'submit' && <SubmitPage onSubmitted={showWaiting} />}

                {user && screen === 'waiting' && (
                    <WaitingPage
                        scanId={scanId}
                        // A rescan has a baseline, so it ends on the comparison. A normal scan ends on the report.
                        onComplete={(scan) => setScreen(scan.baselineScanId ? 'comparison' : 'report')}
                        onBack={() => setScreen('submit')}
                        onSessionEnded={endSession}
                    />
                )}

                {user && screen === 'report' && (
                    <ReportPage
                        scanId={scanId}
                        onNewScan={() => setScreen('submit')}
                        onRescan={showWaiting}
                        onSessionEnded={endSession}
                    />
                )}

                {user && screen === 'comparison' && (
                    <ComparisonPage
                        scanId={scanId}
                        onViewReport={() => setScreen('report')}
                        onNewScan={() => setScreen('submit')}
                        onSessionEnded={endSession}
                    />
                )}
            </main>

            {/* A footer is a landmark, which helps screen reader users move around the page. */}
            <footer className="site-footer">
                <div className="container">
                    <p>Made in Aotearoa New Zealand. A project for IT7745 at Whitecliffe.</p>
                </div>
            </footer>
        </>
    );
}
