// Comparison service: works out what changed between a baseline scan and a rescan. It matches problems by rule ID, so
// it counts problem types, not individual elements.
const comparisonRepository = require('../repositories/comparisonRepository');
const scanRepository = require('../repositories/scanRepository');
const AppError = require('../utils/AppError');

// The heart of the feature. Just a function with no database in it, so it is easy to test.
// Each input is a list like [{ rule_id: 'image-alt', affected_count: 10 }, ...].
//   fixed     = the rule was in the baseline and is gone now
//   remaining = the rule is in both scans
//   new       = the rule was not in the baseline but is in the rescan
function compareViolations(baselineRows, newRows) {
    const before = new Map(baselineRows.map((r) => [r.rule_id, r.affected_count]));
    const after = new Map(newRows.map((r) => [r.rule_id, r.affected_count]));

    const items = [];
    for (const [ruleId, beforeCount] of before) {
        if (after.has(ruleId)) {
            items.push({ ruleId, status: 'remaining', beforeCount, afterCount: after.get(ruleId) });
        } else {
            items.push({ ruleId, status: 'fixed', beforeCount, afterCount: 0 });
        }
    }
    for (const [ruleId, afterCount] of after) {
        if (!before.has(ruleId)) {
            items.push({ ruleId, status: 'new', beforeCount: 0, afterCount });
        }
    }

    const total = (map) => [...map.values()].reduce((sum, n) => sum + n, 0);

    return {
        fixedCount: items.filter((i) => i.status === 'fixed').length,
        remainingCount: items.filter((i) => i.status === 'remaining').length,
        newCount: items.filter((i) => i.status === 'new').length,
        elementChange: total(after) - total(before), // negative means fewer problems than before
        items,
    };
}

// Compares the two scans and saves the result (the repository does the saving in one transaction).
async function createComparison(baselineScanId, newScanId) {
    const baselineRows = await comparisonRepository.getViolationCounts(baselineScanId);
    const newRows = await comparisonRepository.getViolationCounts(newScanId);
    const comparison = compareViolations(baselineRows, newRows);
    await comparisonRepository.saveComparison(baselineScanId, newScanId, comparison);
}

// Returns the comparison for one of the user's rescans, ready to show.
// Returns null if the scan does not exist or is not theirs.
async function getComparison(scanId, userId) {
    const scan = await scanRepository.getScanForUser(scanId, userId);
    if (!scan) return null;

    if (!scan.baseline_scan_id) {
        throw new AppError('NOT_A_RESCAN', 'This scan is not a rescan, so there is nothing to compare.', 404);
    }
    if (scan.status !== 'complete') {
        throw new AppError('NOT_READY', 'This scan has not finished yet.', 409);
    }

    // I work the comparison out the first time someone asks for it, then it is saved and reused.
    // This also means there is no gap between scan finished and comparison ready, so the worker does not need to do
    // anything extra.
    let comparison = await comparisonRepository.getComparison(scanId);
    if (!comparison) {
        await createComparison(scan.baseline_scan_id, scanId);
        comparison = await comparisonRepository.getComparison(scanId);
    }
    if (!comparison) {
        throw new AppError('NO_COMPARISON', 'We could not load the comparison for this scan.', 404);
    }

    // Needed for the before total. The baseline can be missing if it was never this user's, so before can be null.
    const baseline = await scanRepository.getScanForUser(scan.baseline_scan_id, userId);

    const groups = {
        fixed: { label: 'Fixed', items: [] },
        remaining: { label: 'Still to fix', items: [] },
        new: { label: 'New', items: [] },
    };
    for (const row of comparison.items) {
        groups[row.status].items.push({
            ruleId: row.rule_id,
            title: row.title || row.rule_id,
            beforeCount: row.before_count,
            afterCount: row.after_count,
        });
    }

    return {
        scanId: scan.id,
        baselineScanId: scan.baseline_scan_id,
        url: scan.url,
        completedAt: scan.completed_at,
        totals: {
            before: baseline ? baseline.total_affected : null,
            after: scan.total_affected,
            change: comparison.element_change,
        },
        counts: {
            fixed: groups.fixed.items.length,
            remaining: groups.remaining.items.length,
            new: groups.new.items.length,
        },
        groups,
    };
}

module.exports = { compareViolations, createComparison, getComparison };
