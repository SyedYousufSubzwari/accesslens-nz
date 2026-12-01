jest.mock('../src/repositories/scanRepository');
jest.mock('../src/services/scanService');

const scanRepository = require('../src/repositories/scanRepository');
const { processScan } = require('../src/services/scanService');
const { runQueue, start, stop } = require('../src/workers/scanWorker');

beforeEach(() => {
    jest.clearAllMocks();
});

test('runs queued scans one at a time, oldest first', async () => {
    scanRepository.claimNextQueuedScan
        .mockResolvedValueOnce({ id: 'first' })
        .mockResolvedValueOnce({ id: 'second' })
        .mockResolvedValueOnce(null); // the queue is now empty

    const order = [];
    processScan.mockImplementation(async (id) => {
        order.push('start ' + id);
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push('end ' + id);
    });

    await runQueue();

    // The second scan only starts after the first one has ended.
  expect(order).toEqual(['start first', 'end first', 'start second', 'end second']);
});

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