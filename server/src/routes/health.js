const express = require('express');
const pool = require('../db');

const router = express.Router();

// Checks the server is up AND can reach the database.
// Render calls this to decide whether the service is healthy.
router.get('/health', async (req, res) => {
    try {
        await pool.query('SELECT 1'); // the simplest possible database query
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Health check failed:', err.message);
        res.status(500).json({ status: 'error' });
    }
});

module.exports = router;