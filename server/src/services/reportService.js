// Report service: turns the saved rows of a finished scan into the report the user sees.
// No scoring in here. The scores and bands were worked out and saved when the scan ran (scanService), so the same
// page always shows the same report.
const scanRepository = require('../repositories/scanRepository');
const AppError = require('../utils/AppError');

// The three groups, in the order they show on the page. The keys match the priority_band column.
const BAND_LABELS = {
    first: 'Fix first',
    next: 'Fix next',
    later: 'Fix later',
};

// Builds the note about checks a computer cannot judge (axe calls these incomplete).
// Short sentences, because business owners read this (NFR-05).
function humanCheckNote(count) {
    if (!count) return null; // 0 or null: nothing to say
    if (count === 1) return 'One item needs a person to check it. Automated tests cannot judge it.';
    return `${count} items need a person to check them. Automated tests cannot judge them.`;
}

// Returns the full report for one of the user's scans.
// Returns null if the scan does not exist or is not theirs.
// Throws NOT_READY if the scan is still waiting, running, or failed.
async function getReport(scanId, userId) {
    const scan = await scanRepository.getScanForUser(scanId, userId);
    if (!scan) return null;

    if (scan.status !== 'complete') {
        const message =
            scan.status === 'failed' ? 'This scan failed, so there is no report.' : 'This scan has not finished yet.';
        throw new AppError('NOT_READY', message, 409);
    }

    // Both queries only need the scan ID, so they can run at the same time and save a bit of waiting.
    const [violationRows, elementRows] = await Promise.all([
        scanRepository.getReportViolations(scanId),
        scanRepository.getReportElements(scanId),
    ]);

    // Sort the elements into one list per violation, so I can attach them below.
    const elementsByViolation = new Map();
    for (const e of elementRows) {
        if (!elementsByViolation.has(e.violation_id)) elementsByViolation.set(e.violation_id, []);
        elementsByViolation.get(e.violation_id).push({ selector: e.css_selector, snippet: e.html_snippet });
    }

    const groups = {
        first: { label: BAND_LABELS.first, items: [] },
        next: { label: BAND_LABELS.next, items: [] },
        later: { label: BAND_LABELS.later, items: [] },
    };

    // The rows arrive already sorted by score (the SQL does that), so pushing them in order keeps each group sorted.
    for (const row of violationRows) {
        const item = {
            id: row.id,
            ruleId: row.rule_id,
            // If even the fallback entry is missing, show the rule ID rather than nothing.
            title: row.title || row.rule_id,
            whatIsWrong: row.what_is_wrong || null,
            whoItAffects: row.who_it_affects || null,
            fixSteps: row.fix_steps || [],
            builderNotes: row.builder_notes || null, // for example { wix: [...], wordpress: [...] }
            impact: row.impact,
            // only shown in the details area, not in the main text (business owners do not need it)
            wcagCriterion: row.wcag_criterion,
            affectedCount: row.affected_count, // the true count, even if fewer elements are stored
            score: Number(row.priority_score), // the database returns numeric values as text
            effort: row.effort_band,
            elements: elementsByViolation.get(row.id) || [],
        };
        groups[row.priority_band].items.push(item);
    }

    return {
        scanId: scan.id,
        url: scan.url,
        engineVersion: scan.engine_version,
        completedAt: scan.completed_at,
        totalAffected: scan.total_affected,
        counts: {
            first: groups.first.items.length,
            next: groups.next.items.length,
            later: groups.later.items.length,
            total: violationRows.length,
        },
        humanCheckNote: humanCheckNote(scan.incomplete_count),
        groups,
    };
}

module.exports = { getReport };
