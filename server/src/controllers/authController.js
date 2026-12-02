// Controller: reads the request, asks the service to do the work and sends the answer back.
// No business rules in here, those live in authService.
const authService = require('../services/authService');
const { sendError } = require('../utils/respond');

// Name of the login cookie. requireAuth imports this too, so both always use the same name.
const COOKIE_NAME = 'session';

// Cookie settings that keep the session safe:
//  httpOnly : page scripts cannot read it
//  secure   : only sent over HTTPS (on when NODE_ENV is production, which the Dockerfile sets)
//  sameSite : not sent with requests that start on other websites
function cookieOptions(expiresAt) {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: expiresAt,
    };
}

// Turns any error into a JSON answer. Errors I expect keep their own message,
// and anything else is logged here and the user only sees a general message, so no details leak.
function handleError(res, err) {
    if (err instanceof authService.AuthError) {
        return sendError(res, err.status, err.code, err.message);
    }
    console.error('Unexpected error:', err);
    return sendError(res, 500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
}

// POST /api/auth/register. Makes the account and signs the person in straight away.
async function register(req, res) {
    try {
        const { user, token, expiresAt } = await authService.register(req.body.email, req.body.password);
        res.cookie(COOKIE_NAME, token, cookieOptions(expiresAt));
        res.status(201).json({ user: { id: user.id, email: user.email } });
    } catch (err) {
        handleError(res, err);
    }
}

// POST /api/auth/login
async function login(req, res) {
    try {
        const { user, token, expiresAt } = await authService.login(req.body.email, req.body.password);
        res.cookie(COOKIE_NAME, token, cookieOptions(expiresAt));
        res.json({ user });
    } catch (err) {
        handleError(res, err);
    }
}

// POST /api/auth/logout. Deletes the session from the database, then clears the cookie.
async function logout(req, res) {
    try {
        await authService.logout(req.cookies[COOKIE_NAME]);
        res.clearCookie(COOKIE_NAME);
        res.json({ ok: true });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/auth/me. requireAuth has already checked the session, so this just sends the user back. The client asks
// this on load to see if someone is signed in.
function me(req, res) {
    res.json({ user: req.user });
}

module.exports = { register, login, logout, me, COOKIE_NAME };
