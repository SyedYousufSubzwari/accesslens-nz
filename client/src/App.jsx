import { useEffect, useState } from 'react';
import { api } from './api.js';
import AuthForm from './AuthForm.jsx';
import SubmitPage from './SubmitPage.jsx';
import WaitingPage from './WaitingPage.jsx';
import ReportPage from './ReportPage.jsx';

export default function App() {
    // undefined = still asking the server, null = signed out, an object = signed in
    const [user, setUser] = useState(undefined);
    // Which screen to show once signed in: 'submit', 'waiting' or 'report'
    const [screen, setScreen] = useState('submit');
    // The ID of the scan we are waiting for, or showing
    const [scanId, setScanId] = useState(null);

    useEffect(() => {
        api
        .me()
        .then((data) => setUser(data.user))
        .catch(() => setUser(null));
    }, []);

    // Clears the signed-in state and returns to the first screen.
    function endSession() {
        setUser(null);
        setScreen('submit');
        setScanId(null);
    }

    async function handleLogout() {
        try {
        await api.logout();
        } catch {
        // Even if this fails, we show the signed-out screen. The session ends on its own after 24 hours.
        }
        endSession();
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
            <span className="site-name">AccessLens NZ</span>
            {user && (
                <button type="button" className="secondary" onClick={handleLogout}>
                Log out
                </button>
            )}
            </div>
        </header>

        <main className="container">
            {!user && <AuthForm onSignedIn={setUser} />}

            {user && screen === 'submit' && (
            <SubmitPage
                onSubmitted={(id) => {
                setScanId(id);
                setScreen('waiting');
                }}
            />
            )}

            {user && screen === 'waiting' && (
            <WaitingPage
                scanId={scanId}
                onComplete={() => setScreen('report')}
                onBack={() => setScreen('submit')}
                onSessionEnded={endSession}
            />
            )}

            {user && screen === 'report' && (
            <ReportPage
                scanId={scanId}
                onNewScan={() => setScreen('submit')}
                onSessionEnded={endSession}
            />
            )}
        </main>
        </>
    );
}