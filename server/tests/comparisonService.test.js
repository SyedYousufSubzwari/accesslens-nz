// Tests for comparisonService. compareViolations is just a function, so those tests need no mocks at all.
// getComparison needs the two repositories, which are mocked.

jest.mock('../src/repositories/scanRepository');
jest.mock('../src/repositories/comparisonRepository');

const scanRepository = require('../src/repositories/scanRepository');
const comparisonRepository = require('../src/repositories/comparisonRepository');
const { compareViolations, getComparison } = require('../src/services/comparisonService');

describe('compareViolations', () => {
    test('sorts rules into fixed, remaining and new', () => {
        const baseline = [
            { rule_id: 'image-alt', affected_count: 10 },
            { rule_id: 'label', affected_count: 4 },
        ];
        const rescan = [
            { rule_id: 'label', affected_count: 1 },
            { rule_id: 'color-contrast', affected_count: 6 },
        ];
        const result = compareViolations(baseline, rescan);

        expect(result.items).toEqual([
            { ruleId: 'image-alt', status: 'fixed', beforeCount: 10, afterCount: 0 },
            { ruleId: 'label', status: 'remaining', beforeCount: 4, afterCount: 1 },
            { ruleId: 'color-contrast', status: 'new', beforeCount: 0, afterCount: 6 },
        ]);
        expect(result.fixedCount).toBe(1);
        expect(result.remainingCount).toBe(1);
        expect(result.newCount).toBe(1);
    });

    test('the change is the new total minus the baseline total', () => {
        const result = compareViolations([{ rule_id: 'a', affected_count: 10 }], [{ rule_id: 'a', affected_count: 3 }]);
        expect(result.elementChange).toBe(-7);
    });

    test('two clean scans give an empty comparison', () => {
        const result = compareViolations([], []);
        expect(result.items).toEqual([]);
        expect(result.elementChange).toBe(0);
    });
});

describe('getComparison', () => {
    const rescan = { id: 'n1', baseline_scan_id: 'b1', status: 'complete', url: 'https://x.nz/', total_affected: 3 };
    const baseline = { id: 'b1', total_affected: 10 };

    beforeEach(() => {
        jest.clearAllMocks();
        scanRepository.getScanForUser.mockImplementation(async (id) => (id === 'n1' ? rescan : baseline));
    });

    test("returns null for a scan that is not the user's", async () => {
        scanRepository.getScanForUser.mockResolvedValue(null);
        expect(await getComparison('n1', 'someone-else')).toBeNull();
    });

    test('refuses a scan that is not a rescan', async () => {
        scanRepository.getScanForUser.mockResolvedValue({ ...rescan, baseline_scan_id: null });
        await expect(getComparison('n1', 'u1')).rejects.toMatchObject({ code: 'NOT_A_RESCAN' });
    });

    test('works the comparison out when none is saved yet, then groups it', async () => {
        const saved = {
            element_change: -7,
            items: [
                {
                    rule_id: 'image-alt',
                    status: 'fixed',
                    before_count: 10,
                    after_count: 0,
                    title: 'Pictures need a short description',
                },
                {
                    rule_id: 'label',
                    status: 'remaining',
                    before_count: 4,
                    after_count: 3,
                    title: 'Form boxes need labels',
                },
            ],
        };
        comparisonRepository.getComparison.mockResolvedValueOnce(null).mockResolvedValueOnce(saved);
        comparisonRepository.getViolationCounts.mockResolvedValue([]);

        const result = await getComparison('n1', 'u1');

        expect(comparisonRepository.saveComparison).toHaveBeenCalled();
        expect(result.counts).toEqual({ fixed: 1, remaining: 1, new: 0 });
        expect(result.totals).toEqual({ before: 10, after: 3, change: -7 });
        expect(result.groups.fixed.items[0].title).toBe('Pictures need a short description');
    });
});
