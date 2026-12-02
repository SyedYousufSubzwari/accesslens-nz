// Middleware. I put this in front of any route that needs a signed-in user.
// If the session is good it sets req.user and carries on, and if not it answers 401.
const authService = require('../services/authService');
const { sendError } = require('../utils/respond');
const { COOKIE_NAME } = require('../controllers/authController');

// The cookie holds the token, and the database only has its hash, so we hash it again here to look it up (inside
// authService).
async function requireAuth(req, res, next) {
    try {
        const user = await authService.getUserFromToken(req.cookies[COOKIE_NAME]);
        if (!user) {
            return sendError(res, 401, 'UNAUTHENTICATED', 'Please sign in to continue.');
        }
        req.user = user;
        next();
    } catch (err) {
        console.error('Session check failed:', err);
        sendError(res, 500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
    }
}

module.exports = requireAuth;
