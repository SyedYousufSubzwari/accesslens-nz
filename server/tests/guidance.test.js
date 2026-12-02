// Checks every guidance entry against the writing rules in db/seed/guidance.js (NFR-05).
// If I add or edit an entry and it breaks a rule, this test tells me which one.

const { guidanceEntries } = require('../db/seed/guidance');

const MAX_WORDS_PER_SENTENCE = 20;
const BUILDERS = ['wix', 'squarespace', 'wordpress'];

// Collects every piece of text in an entry that a reader sees in the main text (not the WCAG number, that is allowed
// in the details).
function mainTexts(entry) {
    const texts = [entry.title, entry.whatIsWrong, entry.whoItAffects, ...entry.fixSteps];
    if (entry.builderNotes) {
        for (const steps of Object.values(entry.builderNotes)) texts.push(...steps);
    }
    return texts;
}

// Splits text into sentences at a full stop, question mark or exclamation mark followed by a space. Good enough for
// these short entries.
function sentences(text) {
    return text.split(/[.!?]+\s+/).filter((s) => s.trim() !== '');
}

describe.each(guidanceEntries.map((e) => [e.ruleId, e]))('guidance for %s', (ruleId, entry) => {
    test('has all the required parts', () => {
        expect(entry.title).toBeTruthy();
        expect(entry.whatIsWrong).toBeTruthy();
        expect(entry.whoItAffects).toBeTruthy(); // rule 4: the people affected are named
        expect(entry.fixSteps.length).toBeGreaterThanOrEqual(2);
    });

    test('uses short sentences', () => {
        for (const text of mainTexts(entry)) {
            for (const sentence of sentences(text)) {
                const words = sentence.trim().split(/\s+/).length;
                expect(words).toBeLessThanOrEqual(MAX_WORDS_PER_SENTENCE);
            }
        }
    });

    test('has no WCAG numbers in the main text', () => {
        for (const text of mainTexts(entry)) {
            expect(text).not.toMatch(/WCAG/i);
            expect(text).not.toMatch(/\b\d\.\d\.\d{1,2}\b/); // e.g. 1.4.3
        }
    });

    test('only gives notes for the three supported builders', () => {
        if (entry.builderNotes) {
            for (const key of Object.keys(entry.builderNotes)) {
                expect(BUILDERS).toContain(key);
            }
        }
    });

    test('uses an allowed effort band and barrier weight', () => {
        expect(['low', 'medium', 'high']).toContain(entry.effortBand);
        expect([1.0, 1.25, 1.5]).toContain(entry.barrierWeight);
    });
});
