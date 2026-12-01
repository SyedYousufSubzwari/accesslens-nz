// Every error from the API has the same shape, as described in Section 4.5:
// { "error": { "code": "...", "message": "..." } }
function sendError(res, status, code, message) {
    return res.status(status).json({ error: { code, message } });
}

module.exports = { sendError };