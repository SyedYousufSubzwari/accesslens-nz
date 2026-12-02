jest.mock('../src/repositories/scanRepository');
jest.mock('../src/repositories/guidanceRepository');
jest.mock('../src/services/scanRunner', () => {
    class ScanError extends Error {}
    return { runScan: jest.fn(), ScanError };
});

const scanRepository = require('../src/repositories/scanRepository');
const scanService = require('../src/services/scanService');

// By default the user has no recent scans, and createScan hands back what it was given.
beforeEach(() => {
    jest.clearAllMocks();
    scanRepository.countRecentScans.mockResolvedValue(0);
    scanRepository.createScan.mockImplementation(async (data) => ({ id: 's1', status: 'queued', ...data }));
});

// Tests for submitScan and getScanStatus (scanService): the address check, the rate limit and the queue position.
// I use IP addresses in these tests, so the URL check needs no internet.
describe('submitScan', () => {
    test('refuses a private address and saves nothing', async () => {
        await expect(scanService.submitScan('u1', 'http://127.0.0.1')).rejects.toMatchObject({
            code: 'URL_NOT_ALLOWED',
            status: 400,
        });
        expect(scanRepository.createScan).not.toHaveBeenCalled();
    });

    test('refuses an 11th scan within the hour', async () => {
        scanRepository.countRecentScans.mockResolvedValue(10);
        await expect(scanService.submitScan('u1', 'http://8.8.8.8')).rejects.toMatchObject({
            code: 'RATE_LIMITED',
            status: 429,
        });
        expect(scanRepository.createScan).not.toHaveBeenCalled();
    });

    test('queues a scan for a valid public address', async () => {
        const scan = await scanService.submitScan('u1', 'http://8.8.8.8');
        expect(scanRepository.createScan).toHaveBeenCalledWith({ userId: 'u1', url: 'http://8.8.8.8/' });
        expect(scan.status).toBe('queued');
    });
});

describe('getScanStatus', () => {
    test('returns null for a scan that does not belong to the user', async () => {
        scanRepository.getScanForUser.mockResolvedValue(null);
        expect(await scanService.getScanStatus('s1', 'someone-else')).toBeNull();
    });

    test('shows how many scans are ahead of a queued scan', async () => {
        scanRepository.getScanForUser.mockResolvedValue({ id: 's1', status: 'queued', queued_at: new Date() });
        scanRepository.countScansAhead.mockResolvedValue(2);
        const status = await scanService.getScanStatus('s1', 'u1');
        expect(status.aheadOfYou).toBe(2);
    });

    test('does not show a queue position once the scan is running', async () => {
        scanRepository.getScanForUser.mockResolvedValue({ id: 's1', status: 'running', queued_at: new Date() });
        const status = await scanService.getScanStatus('s1', 'u1');
        expect(status.aheadOfYou).toBeNull();
        expect(scanRepository.countScansAhead).not.toHaveBeenCalled();
    });
});
