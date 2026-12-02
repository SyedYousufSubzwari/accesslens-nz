// Tests for scoring. The worked examples are the same numbers as Table 4.5 in the report, so if one of
// these fails, either the code or the report is wrong.

const { calculateScore, getBand, scoreViolation } = require('../src/services/scoring');

describe('calculateScore: the worked examples in Table 4.5', () => {
    // Each row is: rule name, impact, element count, barrier weight, expected score.
    const examples = [
        ['image-alt', 'critical', 3, 1.5, 14.32],
        ['label', 'serious', 10, 1.5, 15.29],
        ['colour-contrast', 'serious', 20, 1.25, 15.17],
        ['heading-order', 'moderate', 2, 1.0, 4.2],
        ['region', 'moderate', 1, 1.0, 3.39],
    ];

    // The title has one placeholder for each value in the row, otherwise Jest prints NaN in the test name.
    test.each(examples)('%s (%s, %i elements, barrier %s) scores %s', (rule, impact, count, barrier, expected) => {
        expect(calculateScore(impact, count, barrier)).toBe(expected);
    });
});

describe('calculateScore: limits and rules', () => {
    test('the element count is capped at 50', () => {
        // 50 elements and 500 elements must give exactly the same score, because the count is capped at 50.
        expect(calculateScore('critical', 500, 1.5)).toBe(calculateScore('critical', 50, 1.5));
    });

    test('the same input always gives the same score', () => {
        expect(calculateScore('serious', 7, 1.25)).toBe(calculateScore('serious', 7, 1.25));
    });

    test('zero elements gives the impact weight times the barrier weight', () => {
        expect(calculateScore('serious', 0, 1.0)).toBe(3);
    });

    test('an unknown impact level throws an error', () => {
        expect(() => calculateScore('huge', 1, 1.0)).toThrow();
    });
});

describe('getBand', () => {
    test('uses the thresholds 8 and 4', () => {
        expect(getBand(8)).toBe('first');
        expect(getBand(7.99)).toBe('next');
        expect(getBand(4)).toBe('next');
        expect(getBand(3.99)).toBe('later');
    });
});

describe('scoreViolation', () => {
    test('returns the score and the band together', () => {
        expect(scoreViolation('critical', 3, 1.5)).toEqual({ score: 14.32, band: 'first' });
        expect(scoreViolation('moderate', 2, 1.0)).toEqual({ score: 4.2, band: 'next' });
        expect(scoreViolation('moderate', 1, 1.0)).toEqual({ score: 3.39, band: 'later' });
    });
});
