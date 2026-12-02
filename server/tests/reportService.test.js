// Tests for reportService. Only scanRepository is mocked, so this checks the grouping, the order and the
// messages for a scan that is not finished.

jest.mock('../src/repositories/scanRepository');

const scanRepository = require('../src/repositories/scanRepository');
const { getReport } = require('../src/services/reportService');

// A finished scan, shaped like a row from the database (so same column names).
const completeScan = {
    id: 's1',
    url: 'https://example.nz/',
    status: 'complete',
    engine_version: '4.14.1',
    total_affected: 15,
    completed_at: new Date(),
    incomplete_count: 0,
};

// Two violation rows, already sorted by score the way the SQL gives them.
// Scores arrive as text from the database (pg does that for numeric), which is why the service turns them into
// numbers.
const violationRows = [
    {
        id: 'v1',
        rule_id: 'image-alt',
        wcag_criterion: '1.1.1',
        impact: 'critical',
        affected_count: 12,
        priority_score: '14.28',
        priority_band: 'first',
        effort_band: 'low',
        title: 'Images need descriptions',
        what_is_wrong: 'x',
        who_it_affects: 'y',
        fix_steps: ['Open the image settings.'],
        builder_notes: null,
    },
    {
        id: 'v2',
        rule_id: 'link-name',
        wcag_criterion: '2.4.4',
        impact: 'serious',
        affected_count: 3,
        priority_score: '5.10',
        priority_band: 'next',
        effort_band: 'low',
        title: 'Links need names',
        what_is_wrong: 'x',
        who_it_affects: 'y',
        fix_steps: ['Add link text.'],
        builder_notes: null,
    },
];

// Every test starts from the complete scan and the two rows, and changes only what it needs to.
beforeEach(() => {
    jest.clearAllMocks();
    scanRepository.getScanForUser.mockResolvedValue(completeScan);
    scanRepository.getReportViolations.mockResolvedValue(violationRows);
    scanRepository.getReportElements.mockResolvedValue([
        { violation_id: 'v1', css_selector: 'img.hero', html_snippet: '<img src="a.jpg">' },
    ]);
});

test("returns null when the scan is not the user's", async () => {
    scanRepository.getScanForUser.mockResolvedValue(null);
    expect(await getReport('s1', 'someone-else')).toBeNull();
});

test('refuses a scan that is not complete yet', async () => {
    scanRepository.getScanForUser.mockResolvedValue({ ...completeScan, status: 'running' });
    await expect(getReport('s1', 'u1')).rejects.toMatchObject({ code: 'NOT_READY', status: 409 });
});

test('says a failed scan has no report', async () => {
    scanRepository.getScanForUser.mockResolvedValue({ ...completeScan, status: 'failed' });
    await expect(getReport('s1', 'u1')).rejects.toMatchObject({ code: 'NOT_READY' });
});

test('puts each violation in the right group with its score as a number', async () => {
    const report = await getReport('s1', 'u1');
    expect(report.groups.first.items).toHaveLength(1);
    expect(report.groups.next.items).toHaveLength(1);
    expect(report.groups.later.items).toHaveLength(0);
    expect(report.groups.first.items[0].score).toBe(14.28);
    expect(report.counts).toEqual({ first: 1, next: 1, later: 0, total: 2 });
});

test('attaches the stored elements to the right violation', async () => {
    const report = await getReport('s1', 'u1');
    expect(report.groups.first.items[0].elements).toEqual([{ selector: 'img.hero', snippet: '<img src="a.jpg">' }]);
    expect(report.groups.next.items[0].elements).toEqual([]); // v2 has none stored
});

test('adds the human-check note only when there are incomplete items', async () => {
    expect((await getReport('s1', 'u1')).humanCheckNote).toBeNull();

    scanRepository.getScanForUser.mockResolvedValue({ ...completeScan, incomplete_count: 2 });
    expect((await getReport('s1', 'u1')).humanCheckNote).toContain('2 items');
});
