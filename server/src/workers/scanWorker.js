// The worker. It is just a simple loop inside the web service. Every few seconds it checks the queue,
// and runs the waiting scans one at a time, oldest first.
// One scan at a time keeps memory low on the free 512 MB tier (risk R2).
const scanRepository = require('../repositories/scanRepository');
const { processScan } = require('../services/scanService');

const POLL_INTERVAL_MS = 3000;

let timer = null;
let busy = false; // true while a scan is running, so two checks can never overlap

// Runs scans until the queue is empty, then stops until the next check.
async function runQueue() {
    if (busy) return;
    busy = true;
    try {
        let scan = await scanRepository.claimNextQueuedScan();
        while (scan) {
            await processScan(scan.id);
            scan = await scanRepository.claimNextQueuedScan();
        }
    } catch (err) {
        // A database problem must not crash the server. I log it and try again at the next check.
        console.error('Worker error:', err.message);
    } finally {
        busy = false;
    }
}

// Called once when the server starts (from index.js).
async function start() {
    // Any scan a restart cut off goes back in the queue (TC-07). Note to self: this also resets scans another copy of
    // the server is running, which is why the local server has to be off during batch runs.
    const reset = await scanRepository.resetStuckScans();
    if (reset > 0) console.log(`Worker: put ${reset} interrupted scan(s) back in the queue`);

    timer = setInterval(runQueue, POLL_INTERVAL_MS);
    runQueue();
}

// Only used by the tests, so the timer does not keep Jest open.
function stop() {
    if (timer) clearInterval(timer);
    timer = null;
}

module.exports = { start, stop, runQueue };
