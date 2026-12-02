// An error I expect can happen and can explain to the user, like a blocked address or the rate limit.
// It carries a code (for the code to check), a message (for the person to read) and an HTTP status.
class AppError extends Error {
    constructor(code, message, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

module.exports = AppError;
