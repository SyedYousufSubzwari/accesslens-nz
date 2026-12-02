// Tests for the worker loop. scanService and the repository are mocked, so no real scan or database is involved.

jest.mock('../src/repositories/scanRepository');
jest.mock('../src/services/scanService');

const scanRepository = require('../src/repositories/scanRepository');
const { processScan } = require('../src/services/scanService');
const { runQueue, start, stop } = require('../src/workers/scanWorker');

// Clear the fake calls so each test starts clean.
beforeEach(() => {
    jest.clearAllMocks();
});

test('runs queued scans one at a time, oldest first', async () => {
    scanRepository.claimNextQueuedScan
        .mockResolvedValueOnce({ id: 'first' })
        .mockResolvedValueOnce({ id: 'second' })
        .mockResolvedValueOnce(null); // the queue is empty now, so the loop stops

    const order = [];
    processScan.mockImplementation(async (id) => {
        order.push('start ' + id);
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push('end ' + id);
    });

    await runQueue();

    // The second scan only starts after the first one has ended. This is the one at a time rule (risk R2).
    expect(order).toEqual(['start first', 'end first', 'start second', 'end second']);
});

// A database error is logged and ignored, so the server keeps running (console.error is faked to keep the test output
// clean).
test('does not crash when the database fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    scanRepository.claimNextQueuedScan.mockRejectedValue(new Error('database is down'));
    await expect(runQueue()).resolves.toBeUndefined();
});

test('puts interrupted scans back in the queue when it starts', async () => {
    scanRepository.resetStuckScans.mockResolvedValue(1);
    scanRepository.claimNextQueuedScan.mockResolvedValue(null);
    jest.spyOn(console, 'log').mockImplementation(() => {});

    await start();
    expect(scanRepository.resetStuckScans).toHaveBeenCalled();
    stop(); // stop the timer so the test can finish
});
