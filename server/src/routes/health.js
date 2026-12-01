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

// TEMPORARY: checks that Chromium can start. We delete this route before submitting,
// because anyone could use it to start browsers on our server.
router.get('/health/browser', async (req, res) => {
    const puppeteer = require('puppeteer');
    let browser;
    try {
        browser = await puppeteer.launch({
        headless: true,
        // These flags are needed to run Chromium inside a small container.
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
        });
        const version = await browser.version(); // e.g. "Chrome/131.0..."
        res.json({ status: 'ok', browser: version });
    } catch (err) {
        console.error('Browser check failed:', err.message);
        res.status(500).json({ status: 'error', message: err.message });
    } finally {
        // Always close the browser, even after an error, or memory leaks.
        if (browser) await browser.close();
    }
});

module.exports = router;