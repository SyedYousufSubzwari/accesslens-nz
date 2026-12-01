import { useState } from 'react';
import { api } from './api.js';

// One form that works as both "Log in" and "Create an account".
// The parent (App) gives us onSignedIn, which we call once the server says yes.
export default function AuthForm({ onSignedIn }) {
    // Each useState is a piece of memory for this form. Typing in a box updates it.
    const [mode, setMode] = useState('login'); // 'login' or 'register'
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(''); // empty means no error to show
    const [busy, setBusy] = useState(false); // true while we wait for the server

    const isRegister = mode === 'register';

    async function handleSubmit(event) {
        event.preventDefault(); // stops the browser from reloading the page
        setError('');
        setBusy(true);
        try {
        // Register and login both answer with { user: { id, email } } and set the login cookie.
        const data = isRegister
            ? await api.register(email, password)
            : await api.login(email, password);
        onSignedIn(data.user);
        } catch (err) {
        // err.message is the plain-language message the server sent, like "Email or password is wrong."
        setError(err.message);
        } finally {
        setBusy(false); // always re-enable the button, whether it worked or not
        }
    }

    function switchMode() {
        setMode(isRegister ? 'login' : 'register');
        setError(''); // an old error does not belong to the other form
    }

    return (
        <div>
        <h1>{isRegister ? 'Create an account' : 'Log in'}</h1>
        <p>Find the accessibility problems on your website, and see which ones to fix first.</p>

        <form onSubmit={handleSubmit} className="card">
            {/* role="alert" makes a screen reader read the error out as soon as it appears */}
            {error && (
            <p className="error" role="alert">
                {error}
            </p>
            )}

            <div className="field">
            {/* htmlFor ties the label to the input, so clicking the label focuses the box */}
            <label htmlFor="email">Email address</label>
            <input
                id="email"
                type="email"
                autoComplete="email" /* lets the browser fill in a saved email */
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
            />
            </div>

            <div className="field">
            <label htmlFor="password">Password</label>
            <input
                id="password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={isRegister ? 'password-hint' : undefined}
            />
            {isRegister && (
                <p id="password-hint" className="hint">
                Use a long password that you do not use on any other site.
                </p>
            )}
            </div>

            <button type="submit" disabled={busy}>
            {busy ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
            </button>
        </form>

        <p>
            {isRegister ? 'Already have an account? ' : 'New here? '}
            <button type="button" className="link-button" onClick={switchMode}>
            {isRegister ? 'Log in' : 'Create an account'}
            </button>
        </p>
        </div>
    );
}