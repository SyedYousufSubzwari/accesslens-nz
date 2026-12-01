// Controller: reads the request, calls the service, and sends the response.
// It holds no business rules.
const authService = require('../services/authService');
const { sendError } = require('../utils/respond');

const COOKIE_NAME = 'session';

// The cookie settings that keep the session safe:
//  httpOnly : page scripts cannot read it
//  secure   : sent only over HTTPS (switched on when deployed)
//  sameSite : not sent with requests that start on other websites
function cookieOptions(expiresAt) {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        expires: expiresAt,
    };
}

// Turns any error into a JSON response. Known errors keep their message,
// and unknown ones are logged and shown as a general message.
function handleError(res, err) {
    if (err instanceof authService.AuthError) {
        return sendError(res, err.status, err.code, err.message);
    }
    console.error('Unexpected error:', err);
    return sendError(res, 500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
}

async function register(req, res) {
    try {
        const { user, token, expiresAt } = await authService.register(req.body.email, req.body.password);
        res.cookie(COOKIE_NAME, token, cookieOptions(expiresAt));
        res.status(201).json({ user: { id: user.id, email: user.email } });
    } catch (err) {
        handleError(res, err);
    }
}

async function login(req, res) {
    try {
        const { user, token, expiresAt } = await authService.login(req.body.email, req.body.password);
        res.cookie(COOKIE_NAME, token, cookieOptions(expiresAt));
        res.json({ user });
    } catch (err) {
        handleError(res, err);
    }
}

async function logout(req, res) {
    try {
        await authService.logout(req.cookies[COOKIE_NAME]);
        res.clearCookie(COOKIE_NAME);
        res.json({ ok: true });
    } catch (err) {
        handleError(res, err);
    }
}

// Returns the signed-in user. requireAuth has already checked the session.
function me(req, res) {
    res.json({ user: req.user });
}

module.exports = { register, login, logout, me, COOKIE_NAME };