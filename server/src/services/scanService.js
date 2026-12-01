// Scan service: runs one queued scan from start to finish.
// It decides WHAT happens. The repositories save the data and the runner drives the browser.
const scanRepository = require('../repositories/scanRepository');
const guidanceRepository = require('../repositories/guidanceRepository');
const { runScan, ScanError } = require('./scanRunner');
const { scoreViolation } = require('./scoring');

// Used if the database has no fallback entry at all.
const DEFAULT_RULE = { effortBand: 'medium', barrierWeight: 1.0 };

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

module.exports = { processScan };