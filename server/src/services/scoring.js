// ---------------------------------------------------------------
// Scoring service: turns one violation type into a priority score
// and a band (Fix first, Fix next, Fix later).
// The numbers here are my own starting values (Section 4.4.4), and E3 is what tests them against a manual ranking.
// Only the impact levels come from axe-core, the rest is my own scheme.
// ---------------------------------------------------------------

// Weight for each impact level that axe-core reports.
const IMPACT_WEIGHTS = {
    critical: 4,
    serious: 3,
    moderate: 2,
    minor: 1,
};

// 8 or more is first, 4 up to (not including) 8 is next, anything lower is later. These are the DB values, the report
// shows Fix first, Fix next and Fix later.
const FIRST_THRESHOLD = 8;
const NEXT_THRESHOLD = 4;

// Only the first 50 elements count towards the score, so one huge problem
// (200 unlabelled links) cannot push every other problem out of sight. The log part already flattens it a lot, this
// is just a safety stop.
const MAX_ELEMENTS = 50;

// Rounds to 2 decimal places, which matches the numeric(6,2) column in the database. This is why a rescan of the same
// page gets the exact same score (NFR-03).
function round2(value) {
    return Math.round(value * 100) / 100;
}

// Calculates the priority score for one type of violation.
//   impact        : 'critical' | 'serious' | 'moderate' | 'minor'  (from axe-core)
//   elementCount  : how many elements on the page have this problem (n)
//   barrierWeight : 1.50, 1.25 or 1.00 (from the rule_guidance table)
function calculateScore(impact, elementCount, barrierWeight) {
    const impactWeight = IMPACT_WEIGHTS[impact];
    if (impactWeight === undefined) {
        throw new Error('Unknown impact level: ' + impact);
    }

    // The count is capped at 50. Math.max(0, ...) protects against a negative number.
    const n = Math.min(Math.max(0, elementCount), MAX_ELEMENTS);

    // Math.log is the natural log (ln). The 1 + n means a count of 0 gives ln(1) = 0, so each extra element adds a
    // bit less than the one before.
    const countFactor = 1 + Math.log(1 + n);

    return round2(impactWeight * countFactor * barrierWeight);
}

// Turns a score into one of the three groups shown in the report.
// Compare the rounded score, so the band always matches the number the user sees.
function getBand(score) {
    if (score >= FIRST_THRESHOLD) return 'first';
    if (score >= NEXT_THRESHOLD) return 'next';
    return 'later';
}

// Shortcut that does both steps and gives them back together. scanService uses this one.
function scoreViolation(impact, elementCount, barrierWeight) {
    const score = calculateScore(impact, elementCount, barrierWeight);
    return { score, band: getBand(score) };
}

module.exports = {
    calculateScore,
    getBand,
    scoreViolation,
    IMPACT_WEIGHTS,
    FIRST_THRESHOLD,
    NEXT_THRESHOLD,
    MAX_ELEMENTS,
};
