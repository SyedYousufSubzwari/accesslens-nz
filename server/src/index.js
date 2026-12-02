// Where the server starts. npm start runs this file, and npm run dev runs it with auto restart.

require('dotenv').config(); // has to run first, before anything else reads process.env

const app = require('./app');
const scanWorker = require('./workers/scanWorker');
const { closeBrowser } = require('./services/scanRunner');

// Render gives me the port in process.env.PORT. Locally it falls back to 3000.
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    // Server is up, so start the worker that runs the queued scans.
    scanWorker.start().catch((err) => console.error('Could not start the scan worker:', err.message));
});

// Render sends a stop signal every time it restarts or redeploys the service.
// I stop the worker and close Chromium properly so nothing is left hanging. A scan cut off halfway
// goes back in the queue next time the server starts (resetStuckScans in scanRepository).
async function shutdown() {
    scanWorker.stop();
    server.close();
    await closeBrowser();
    process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
