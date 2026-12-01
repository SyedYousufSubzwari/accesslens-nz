// The worker: a simple loop inside the web service. Every few seconds it checks the queue,
// and runs waiting scans one at a time, oldest first.
// One scan at a time keeps memory use low on the free 512 MB tier (risk R2).
const scanRepository = require('../repositories/scanRepository');
const { processScan } = require('../services/scanService');

const POLL_INTERVAL_MS = 3000;

let timer = null;
let busy = false; // true while a scan is running, so two checks never overlap

// Runs scans until the queue is empty.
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
        // A problem with the database must not crash the server. We log it and try again next time.
        console.error('Worker error:', err.message);
    } finally {
        busy = false;
    }
}

// Called once when the server starts.
async function start() {
    // Scans interrupted by a restart go back in the queue (TC-07).
    const reset = await scanRepository.resetStuckScans();
    if (reset > 0) console.log(`Worker: put ${reset} interrupted scan(s) back in the queue`);

    timer = setInterval(runQueue, POLL_INTERVAL_MS);
    runQueue();
    }

    function stop() {
    if (timer) clearInterval(timer);
    timer = null;
}

module.exports = { start, stop, runQueue };