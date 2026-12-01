require('dotenv').config(); // must run before anything reads process.env

const app = require('./app');
const scanWorker = require('./workers/scanWorker');
const { closeBrowser } = require('./services/scanRunner');

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
    // Start the background worker once the server is up.
    scanWorker.start().catch((err) => console.error('Could not start the scan worker:', err.message));
});

// Render sends a stop signal when it restarts or redeploys the service.
// We stop the worker and close the browser tidily. A scan cut off halfway
// goes back in the queue the next time the server starts.
async function shutdown() {
    scanWorker.stop();
    server.close();
    await closeBrowser();
    process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);