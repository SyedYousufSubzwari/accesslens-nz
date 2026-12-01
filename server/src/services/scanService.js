// Scan service: the rules for submitting a scan, checking its status, and running it.
// It decides WHAT happens. The repositories save the data and the runner drives the browser.
const scanRepository = require('../repositories/scanRepository');
const guidanceRepository = require('../repositories/guidanceRepository');
const { runScan, ScanError } = require('./scanRunner');
const { scoreViolation } = require('./scoring');
const { validateUrl } = require('./urlValidator');
const AppError = require('../utils/AppError');

// The rate limit from Section 4.4.3. The default is 10 scans an hour.
// For local testing we can raise it with MAX_SCANS_PER_HOUR in server/.env.
// On Render we do not set it, so the real limit applies to everyone online.
const MAX_SCANS_PER_HOUR = Number(process.env.MAX_SCANS_PER_HOUR) || 10;

// Used if the database has no fallback entry at all.
const DEFAULT_RULE = { effortBand: 'medium', barrierWeight: 1.0 };

// Checks the address and the rate limit, then puts a new scan in the queue.
async function submitScan(userId, rawUrl) {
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

    return scanRepository.createScan({ userId, url: check.url });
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
        queuedAt: scan.queued_at,
        completedAt: scan.completed_at,
    };
}

// Runs one scan from start to finish. The worker calls this.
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
        // so we log the details for ourselves and show the user a general message.
        let message = 'Something went wrong while saving the scan.';
        if (err instanceof ScanError) {
        message = err.message;
        } else {
        console.error('Scan processing failed:', err);
        }
        await scanRepository.markFailed(scanId, message);
    }
}

module.exports = { submitScan, getScanStatus, processScan };