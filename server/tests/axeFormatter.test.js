// Tests for axeFormatter: the criterion from the tags, the cap of 50 elements and the 200 character cut.

const { formatViolations, wcagCriterionFromTags } = require('../src/services/axeFormatter');

describe('wcagCriterionFromTags', () => {
    test('finds the criterion number in the tags', () => {
        expect(wcagCriterionFromTags(['cat.text-alternatives', 'wcag2a', 'wcag111'])).toBe('1.1.1');
        expect(wcagCriterionFromTags(['wcag21aa', 'wcag1411'])).toBe('1.4.11'); // two-digit last part
    });

    test('returns null when there is no criterion', () => {
        expect(wcagCriterionFromTags(['best-practice'])).toBeNull();
        expect(wcagCriterionFromTags([])).toBeNull();
    });
});

describe('formatViolations', () => {
    test('keeps the true count but stores at most 50 elements', () => {
        const nodes = Array.from({ length: 120 }, (_, i) => ({ target: ['#item' + i], html: '<a></a>' }));
        const result = formatViolations([{ id: 'link-name', impact: 'serious', tags: ['wcag244'], count: 120, nodes }]);

        expect(result[0].affectedCount).toBe(120);
        expect(result[0].elements).toHaveLength(50);
        expect(result[0].wcagCriterion).toBe('2.4.4');
    });

    test('cuts long HTML snippets to 200 characters', () => {
        const longHtml = '<div>' + 'x'.repeat(500) + '</div>';
        const result = formatViolations([
            { id: 'region', impact: 'moderate', tags: [], count: 1, nodes: [{ target: ['div'], html: longHtml }] },
        ]);
        expect(result[0].elements[0].html.length).toBeLessThanOrEqual(200);
    });

    test('joins selectors from inside iframes into one string', () => {
        const result = formatViolations([
            {
                id: 'label',
                impact: 'critical',
                tags: [],
                count: 1,
                nodes: [{ target: [['iframe', 'input']], html: '<input>' }],
            },
        ]);
        expect(result[0].elements[0].selector).toBe('iframe input');
    });

    test('uses minor when axe gives no impact', () => {
        const result = formatViolations([{ id: 'x', impact: null, tags: [], count: 1, nodes: [] }]);
        expect(result[0].impact).toBe('minor');
    });
});
