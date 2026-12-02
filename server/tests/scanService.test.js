// Tests for processScan (scanService): scoring, saving and the failure messages.
// jest.mock swaps a real file for a fake one in this test. scanRunner is faked so no browser opens,
// and the repositories are faked so no database is needed.
jest.mock('../src/services/scanRunner', () => {
    class ScanError extends Error {}
    return { runScan: jest.fn(), ScanError };
});
jest.mock('../src/repositories/scanRepository');
jest.mock('../src/repositories/guidanceRepository');

const scanRepository = require('../src/repositories/scanRepository');
const guidanceRepository = require('../src/repositories/guidanceRepository');
const { runScan, ScanError } = require('../src/services/scanRunner');
const { processScan } = require('../src/services/scanService');

// Clear the fake calls, then make getScanById always find the same scan.
beforeEach(() => {
    jest.clearAllMocks();
    scanRepository.getScanById.mockResolvedValue({ id: 's1', url: 'https://example.com' });
});

// Builds one fake violation the way scanRunner gives it back.
function fakeViolation(ruleId, impact, count) {
    return { ruleId, impact, wcagCriterion: null, affectedCount: count, elements: [] };
}

test('scores each violation using the weight from the guidance table', async () => {
    runScan.mockResolvedValue({
        engineVersion: '4.14.1',
        incompleteCount: 2,
        violations: [fakeViolation('image-alt', 'critical', 3)],
    });
    guidanceRepository.getAllGuidanceRules.mockResolvedValue(
        new Map([['image-alt', { effortBand: 'low', barrierWeight: 1.5 }]])
    );

    await processScan('s1');

    const saved = scanRepository.saveResults.mock.calls[0][1];
    expect(saved.violations[0].priorityScore).toBe(14.32);
    expect(saved.violations[0].priorityBand).toBe('first');
    expect(saved.violations[0].effortBand).toBe('low');
    expect(saved.incompleteCount).toBe(2);
});

test('uses the fallback entry for a rule that has no guidance', async () => {
    runScan.mockResolvedValue({
        engineVersion: '4.14.1',
        incompleteCount: 0,
        violations: [fakeViolation('region', 'moderate', 1)],
    });
    guidanceRepository.getAllGuidanceRules.mockResolvedValue(
        new Map([['fallback', { effortBand: 'medium', barrierWeight: 1.0 }]])
    );

    await processScan('s1');

    const saved = scanRepository.saveResults.mock.calls[0][1];
    expect(saved.violations[0].priorityScore).toBe(3.39);
    expect(saved.violations[0].effortBand).toBe('medium');
});

test('records a friendly message when the scan fails', async () => {
    runScan.mockRejectedValue(new ScanError('The page took too long to load.'));

    await processScan('s1');

    expect(scanRepository.markFailed).toHaveBeenCalledWith('s1', 'The page took too long to load.');
    expect(scanRepository.saveResults).not.toHaveBeenCalled();
});

test('hides the details of an unexpected error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {}); // keep the test output quiet
    runScan.mockRejectedValue(new Error('secret database detail'));

    await processScan('s1');

    expect(scanRepository.markFailed).toHaveBeenCalledWith('s1', 'Something went wrong while saving the scan.');
});
