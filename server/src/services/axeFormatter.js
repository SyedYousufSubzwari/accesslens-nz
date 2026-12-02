// ---------------------------------------------------------------
// Turns the raw output of axe-core into the simple shape I store
// and score. No browser or database code in here, so it is easy to test (axeFormatter.test.js).
// ---------------------------------------------------------------

// keep at most 50 example elements per violation, enough to find the problem without a huge table
const MAX_ELEMENTS_STORED = 50;
// and cut each HTML snippet to 200 characters (scanRunner already cuts it to 500 inside the page to keep the transfer
// small)
const MAX_SNIPPET_LENGTH = 200;

// axe-core tags look like 'wcag111' for criterion 1.1.1 or 'wcag1411' for 1.4.11.
// Level tags like 'wcag2a' or 'wcag21aa' have letters in them, so they do not match. Remember: only the first
// matching tag is kept, so a rule that maps to two criteria only shows one.
function wcagCriterionFromTags(tags = []) {
    for (const tag of tags) {
        const match = /^wcag(\d)(\d)(\d{1,2})$/.exec(tag);
        if (match) return `${match[1]}.${match[2]}.${match[3]}`;
    }
    return null; // some rules (best practices) have no WCAG criterion
}

// Cuts text to a maximum length so the database column (varchar 200) never overflows.
function truncate(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.slice(0, maxLength - 1) + '…';
}

// axe-core reports an element's position as a list of CSS selectors.
// Elements inside iframes or shadow DOM give a list inside a list, so I flatten it
// into one readable string.
function selectorToString(target) {
    if (Array.isArray(target)) return target.flat(Infinity).join(' ');
    return String(target);
}

// Input: the simplified violations scanRunner collects from the page.
// Each one looks like { id, impact, tags, count, nodes: [{ target, html }] }.
function formatViolations(rawViolations) {
    return rawViolations.map((v) => ({
        ruleId: v.id,
        // If axe gives no impact I treat it as minor, so scoring never crashes.
        impact: v.impact || 'minor',
        wcagCriterion: wcagCriterionFromTags(v.tags),
        // The true number of affected elements, even though only up to 50 examples are stored. This number is what
        // the score uses.
        affectedCount: v.count,
        elements: v.nodes.slice(0, MAX_ELEMENTS_STORED).map((node) => ({
            selector: selectorToString(node.target),
            html: truncate(node.html || '', MAX_SNIPPET_LENGTH),
        })),
    }));
}

module.exports = { formatViolations, wcagCriterionFromTags, MAX_ELEMENTS_STORED, MAX_SNIPPET_LENGTH };
