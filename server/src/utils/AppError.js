// An error we expect and can explain to the user.
// It carries a code (for programs), a message (for people) and an HTTP status.
class AppError extends Error {
    constructor(code, message, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

module.exports = AppError;