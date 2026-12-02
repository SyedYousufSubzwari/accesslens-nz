// Repository: the only file that reads and writes the sessions table.
// The session ID in the database is the hash of the token, never the token itself.
const pool = require('../db');

// Saves a new session. Called when someone registers or logs in.
async function createSession(tokenHash, userId, expiresAt) {
    await pool.query('INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)', [
        tokenHash,
        userId,
        expiresAt,
    ]);
}

// Finds a session that has not expired, together with its user. Note to self: expired rows are never deleted, they
// just stop matching. Fine for now, but a cleanup would be good later.
async function findValidSession(tokenHash) {
    const result = await pool.query(
        `SELECT s.id, u.id AS user_id, u.email
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.id = $1 AND s.expires_at > now()`,
        [tokenHash]
    );
    return result.rows[0];
}

// Called on logout.
async function deleteSession(tokenHash) {
    await pool.query('DELETE FROM sessions WHERE id = $1', [tokenHash]);
}

module.exports = { createSession, findValidSession, deleteSession };
