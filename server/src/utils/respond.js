// Every error from the API has the same shape (Section 4.5), so the client only has one thing to handle:
// { "error": { "code": "...", "message": "..." } }
function sendError(res, status, code, message) {
    return res.status(status).json({ error: { code, message } });
}

module.exports = { sendError };
