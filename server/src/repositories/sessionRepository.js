// Repository: the only code that reads and writes the sessions table.
// The session ID in the database is the HASH of the token, never the token itself.
const pool = require('../db');

async function createSession(tokenHash, userId, expiresAt) {
    await pool.query(
        'INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, userId, expiresAt]
    );
}

// Finds a session that has not expired, together with its user.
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

async function deleteSession(tokenHash) {
    await pool.query('DELETE FROM sessions WHERE id = $1', [tokenHash]);
}

module.exports = { createSession, findValidSession, deleteSession };