const express = require('express');
const pool = require('../db');

const router = express.Router();

// Checks the server is up and that it can also reach the database.
// Render calls this to decide if the service is healthy, and the batch tool uses it to wake the site up.
router.get('/health', async (req, res) => {
    try {
        await pool.query('SELECT 1'); // the smallest query there is, it only proves the connection works
        res.json({ status: 'ok' });
    } catch (err) {
        console.error('Health check failed:', err.message);
        res.status(500).json({ status: 'error' });
    }
});

module.exports = router;
