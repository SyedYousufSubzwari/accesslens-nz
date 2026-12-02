// Quick test tool: node scripts/try-scan.js https://some-site.com. It only scans and prints, nothing touches the
// database.
const { runScan, closeBrowser } = require('../src/services/scanRunner');
const { scoreViolation } = require('../src/services/scoring');

async function main() {
    const url = process.argv[2];
    if (!url) {
        console.log('Usage: node scripts/try-scan.js https://some-site.com');
        return;
    }

    const start = Date.now();
    try {
        const result = await runScan(url);
        console.log(
            `axe-core ${result.engineVersion}: ${result.violations.length} rule types failed, ${result.incompleteCount} need a human check`
        );

        for (const v of result.violations) {
            // The barrier weight is fixed at 1.0 here. In the real tool it comes from the database, so these scores
            // will not match the report exactly.
            const { score, band } = scoreViolation(v.impact, v.affectedCount, 1.0);
            console.log(`  [${band}] ${v.ruleId} (${v.impact}) x${v.affectedCount}, score ${score}`);
        }
    } catch (err) {
        console.log('Scan failed:', err.message);
    } finally {
        await closeBrowser();
        console.log(`Took ${((Date.now() - start) / 1000).toFixed(1)} s`);
    }
}

main();
