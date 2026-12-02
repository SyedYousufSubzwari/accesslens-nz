// Auth service: the rules for registering, logging in and checking sessions. The controller calls this, and this
// calls the repositories.
const crypto = require('crypto');
const argon2 = require('argon2');
const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');

// A session lasts 24 hours. The controller uses this number for the cookie expiry too, so they always match.
const SESSION_HOURS = 24;

// Argon2id with the settings from Section 4.4.3: 19 MiB of memory (19456 KiB),
// 2 passes and 1 thread. This is one of the combinations OWASP recommends, and it is light enough for the small free
// server.
const ARGON_OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

// Simple check only: something, an @, something, a dot, something. The real proof an email works would be sending
// one, and I am not doing that.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Same idea as AppError (it does the same job), but this one is only used in this file. The controller reads the code
// and status to answer correctly.
class AuthError extends Error {
    constructor(code, message, status) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

// Checks the email and password the user typed. Returns the email in lower case so Sam@x.nz and sam@x.nz are the same
// account.
function validateCredentials(email, password) {
    if (typeof email !== 'string' || typeof password !== 'string') {
        throw new AuthError('INVALID_INPUT', 'Please enter an email address and a password.', 400);
    }
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > 254 || !EMAIL_PATTERN.test(cleanEmail)) {
        throw new AuthError('INVALID_INPUT', 'Please enter a valid email address.', 400);
    }
    // The maximum stops someone sending a huge fake password to make the server work hard hashing it.
    if (password.length < 8 || password.length > 128) {
        throw new AuthError('INVALID_INPUT', 'Your password must be between 8 and 128 characters.', 400);
    }
    return cleanEmail;
}

// The database only stores this hash of the token. If the database ever leaked,
// the stored values could not be used to log in, because the real token is only ever in the cookie.
function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex'); // 64 characters
}

// Makes a random token, saves its hash, and returns the token so the controller can put it in the cookie.
async function startSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
    await sessionRepository.createSession(hashToken(token), userId, expiresAt);
    return { token, expiresAt };
}

// Register: check the input, hash the password, save the user, then sign them in straight away.
async function register(email, password) {
    const cleanEmail = validateCredentials(email, password);
    const passwordHash = await argon2.hash(password, ARGON_OPTIONS);

    let user;
    try {
        user = await userRepository.createUser(cleanEmail, passwordHash);
    } catch (err) {
        if (err.code === '23505') {
            // '23505' is Postgres saying this value has to be unique and it already exists. Checking this way (and
            // not looking first) means two sign-ups at the same time cannot both get through.
            throw new AuthError('EMAIL_TAKEN', 'An account with that email already exists.', 409);
        }
        throw err;
    }

    const session = await startSession(user.id);
    return { user, ...session };
}

// A fake hash for when the email does not exist, so a wrong email takes about as long
// as a wrong password. Stops someone working out which emails have accounts by timing the replies. Made once, then
// reused.
let dummyHashPromise = null;
function getDummyHash() {
    if (!dummyHashPromise) dummyHashPromise = argon2.hash('not-a-real-password', ARGON_OPTIONS);
    return dummyHashPromise;
}

// Login: same message for a wrong email and a wrong password, on purpose.
async function login(email, password) {
    const failure = new AuthError('INVALID_CREDENTIALS', 'The email or password is not right.', 401);

    if (typeof email !== 'string' || typeof password !== 'string') throw failure;
    const user = await userRepository.findByEmail(email.trim().toLowerCase());

    const hashToCheck = user ? user.password_hash : await getDummyHash();
    const passwordOk = await argon2.verify(hashToCheck, password);

    // Same message whether the email or the password was wrong.
    if (!user || !passwordOk) throw failure;

    const session = await startSession(user.id);
    return { user: { id: user.id, email: user.email }, ...session };
}

// Logout: remove the session row so the cookie stops working even if someone kept a copy.
async function logout(token) {
    if (token) await sessionRepository.deleteSession(hashToken(token));
}

// Used on every protected request (through requireAuth). Returns { id, email }, or null if the token is missing,
// unknown or expired.
async function getUserFromToken(token) {
    if (!token || typeof token !== 'string') return null;
    const session = await sessionRepository.findValidSession(hashToken(token));
    if (!session) return null;
    return { id: session.user_id, email: session.email };
}

module.exports = { register, login, logout, getUserFromToken, AuthError, SESSION_HOURS };
