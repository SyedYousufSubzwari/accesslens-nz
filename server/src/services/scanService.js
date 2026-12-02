// Scan service: the rules for submitting a scan, checking its status, and running it.
// This file decides what happens. The repositories save the data and scanRunner drives the browser.
const scanRepository = require('../repositories/scanRepository');
const guidanceRepository = require('../repositories/guidanceRepository');
const { runScan, ScanError } = require('./scanRunner');
const { scoreViolation } = require('./scoring');
const { validateUrl } = require('./urlValidator');
const AppError = require('../utils/AppError');

// The rate limit from Section 4.4.3. The default is 10 scans an hour per user.
// For local testing I raise it with MAX_SCANS_PER_HOUR in server/.env (1000 on my laptop, for the batch runs).
// On Render it is not set, so the real limit applies to everyone online. Remember: do not set it on Render.
const MAX_SCANS_PER_HOUR = Number(process.env.MAX_SCANS_PER_HOUR) || 10;

// Only used if the database has no fallback entry at all (it should never happen).
const DEFAULT_RULE = { effortBand: 'medium', barrierWeight: 1.0 };

// Checks the address and the rate limit, then puts a new scan in the queue.
// New scans and rescans both go through here, so they get the same checks.
// baselineScanId is only given for a rescan.
async function queueScan(userId, rawUrl, baselineScanId) {
    const check = await validateUrl(rawUrl);
    if (!check.ok) {
        throw new AppError('URL_NOT_ALLOWED', check.reason, 400);
    }

    const recentScans = await scanRepository.countRecentScans(userId);
    if (recentScans >= MAX_SCANS_PER_HOUR) {
        throw new AppError(
            'RATE_LIMITED',
            `You can run ${MAX_SCANS_PER_HOUR} scans an hour. Please try again later.`,
            429
        );
    }

    return scanRepository.createScan({ userId, url: check.url, baselineScanId });
}

// A brand new scan of an address the user typed.
async function submitScan(userId, rawUrl) {
    return queueScan(userId, rawUrl);
}

// Scans the same page again, with the earlier scan as the baseline.
// Returns null if the earlier scan does not exist or is not the user's.
async function submitRescan(userId, baselineScanId) {
    const baseline = await scanRepository.getScanForUser(baselineScanId, userId);
    if (!baseline) return null;

    // I can only compare against a scan that finished. A failed baseline has no results.
    if (baseline.status !== 'complete') {
        throw new AppError('NOT_READY', 'You can only scan again after a scan has finished.', 409);
    }

    // The address gets checked again (inside queueScan), because the site's DNS could have changed since the first
    // scan.
    return queueScan(userId, baseline.url, baseline.id);
}

// Returns the status of one of the user's scans, or null if it does not exist or is not theirs.
async function getScanStatus(scanId, userId) {
    const scan = await scanRepository.getScanForUser(scanId, userId);
    if (!scan) return null;

    // The queue position only matters while the scan is waiting.
    let aheadOfYou = null;
    if (scan.status === 'queued') {
        aheadOfYou = await scanRepository.countScansAhead(scan);
    }

    return {
        id: scan.id,
        url: scan.url,
        status: scan.status,
        errorMessage: scan.error_message,
        aheadOfYou,
        totalAffected: scan.total_affected,
        baselineScanId: scan.baseline_scan_id, // set when this scan is a rescan, so the screen shows a comparison
        queuedAt: scan.queued_at,
        completedAt: scan.completed_at,
    };
}

// Runs one scan from start to finish. The worker calls this, and it never throws, so one bad scan cannot stop the
// queue.
async function processScan(scanId) {
    const scan = await scanRepository.getScanById(scanId);
    if (!scan) throw new Error('Scan not found: ' + scanId);

    await scanRepository.markRunning(scanId);

    try {
        const result = await runScan(scan.url);
        const rules = await guidanceRepository.getAllGuidanceRules();

        // Score every violation. A rule with no guidance entry uses the 'fallback' entry.
        const scored = result.violations.map((v) => {
            const rule = rules.get(v.ruleId) || rules.get('fallback') || DEFAULT_RULE;
            const { score, band } = scoreViolation(v.impact, v.affectedCount, rule.barrierWeight);
            return { ...v, priorityScore: score, priorityBand: band, effortBand: rule.effortBand };
        });

        await scanRepository.saveResults(scanId, {
            engineVersion: result.engineVersion,
            incompleteCount: result.incompleteCount,
            violations: scored,
        });
    } catch (err) {
        // A ScanError already has a message that is safe to show. Anything else is a bug,
        // so I log the details for myself and show the user a general message.
        // A failed rescan never touches the baseline scan, because the baseline is a separate row
        let message = 'Something went wrong while saving the scan.';
        if (err instanceof ScanError) {
            message = err.message;
        } else {
            console.error('Scan processing failed:', err);
        }
        await scanRepository.markFailed(scanId, message);
    }
}

module.exports = { submitScan, submitRescan, getScanStatus, processScan };
