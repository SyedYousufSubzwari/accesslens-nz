// Repository: the only code that reads and writes the users table.
const pool = require('../db');

// Adds a user. If the email already exists, Postgres throws an error with code '23505'.
async function createUser(email, passwordHash) {
    const result = await pool.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
        [email, passwordHash]
    );
    return result.rows[0];
}

// Returns the user with this email, or undefined if there is none.
async function findByEmail(email) {
    const result = await pool.query(
        'SELECT id, email, password_hash FROM users WHERE email = $1',
        [email]
    );
    return result.rows[0];
}

module.exports = { createUser, findByEmail };