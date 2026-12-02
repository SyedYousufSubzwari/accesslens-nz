// Tests for csvExport: the quoting rules, the formula protection (CSV injection) and the row order.

const { reportToCsv, cell } = require('../src/services/csvExport');

describe('cell', () => {
    test('wraps text with commas in quotes and doubles quotes inside', () => {
        expect(cell('Links, buttons')).toBe('"Links, buttons"');
        expect(cell('Say "hi"')).toBe('"Say ""hi"""');
    });

    test('stops a spreadsheet formula from running', () => {
        expect(cell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
        expect(cell('@cmd')).toBe("'@cmd");
    });

    test('turns empty values into an empty cell', () => {
        expect(cell(null)).toBe('');
        expect(cell(undefined)).toBe('');
    });
});

describe('reportToCsv', () => {
    const report = {
        groups: {
            first: {
                label: 'Fix first',
                items: [
                    {
                        title: 'Pictures need a short description',
                        whatIsWrong: 'No text, so screen readers skip it',
                        ruleId: 'image-alt',
                        wcagCriterion: '1.1.1',
                        impact: 'critical',
                        affectedCount: 10,
                        score: 20.39,
                        effort: 'low',
                    },
                ],
            },
            next: { label: 'Fix next', items: [] },
            later: { label: 'Fix later', items: [] },
        },
    };

    test('has a header row and one row for each problem', () => {
        const lines = reportToCsv(report).trim().split('\r\n');
        expect(lines).toHaveLength(2);
        expect(lines[0]).toContain('Places affected');
        expect(lines[1]).toContain('Fix first');
        expect(lines[1]).toContain('20.39');
    });
});
