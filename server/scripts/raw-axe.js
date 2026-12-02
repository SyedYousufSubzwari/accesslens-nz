// E2, completeness check.
// Loads one page, runs axe-core directly, saves the raw output, and compares it two ways:
//   1. against what our formatter would keep (always)
//   2. against what is really saved in the database for a scan (if you give a scan ID)
// Any row marked CHECK means something got lost or changed on the way into the report.
//
// Usage (from the server folder):
//   node scripts/raw-axe.js <url> <label> [scanId]
// The scan ID is the scan_id column from a batch scans CSV file for the same page.
//
// Note to self: this script waits for the network to go quiet (networkidle2) and does not block images,
// so it loads the page a bit differently to the scanner. That is fine. The point is to compare what axe
// finds with what ends up saved.
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const axe = require('axe-core');
const { validateUrl } = require('../src/services/urlValidator');
const { formatViolations, MAX_ELEMENTS_STORED } = require('../src/services/axeFormatter');
const scanRepository = require('../src/repositories/scanRepository');

// The same rule sets the scanner uses (keep these in sync with AXE_TAGS in scanRunner).
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function main() {
    const [rawUrl, label = 'page', scanId] = process.argv.slice(2);
    if (!rawUrl) {
        console.error('Usage: node scripts/raw-axe.js <url> <label> [scanId]');
        process.exit(1);
    }

    const check = await validateUrl(rawUrl); // same address check as everywhere else
    if (!check.ok) {
        console.error('Address not allowed: ' + check.reason);
        process.exit(1);
    }

    const browser = await puppeteer.launch({
        headless: true,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });

    try {
        const page = await browser.newPage();
        await page.setBypassCSP(true); // lets me add axe even if the site forbids extra scripts
        await page.goto(check.url, { waitUntil: 'networkidle2', timeout: 60000 });
        await new Promise((resolve) => setTimeout(resolve, 1500)); // let the page settle, same as the scanner does

        // Add axe-core to the page, then run it with the same rule sets as the scanner.
        await page.evaluate(axe.source);
        const results = await page.evaluate(
            (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }),
            TAGS
        );

        // Save everything axe found, untouched, so I can look at it later.
        fs.mkdirSync('batch-data', { recursive: true });
        const file = path.join('batch-data', `raw-${label}.json`);
        fs.writeFileSync(
            file,
            JSON.stringify(
                {
                    url: check.url,
                    axeVersion: axe.version,
                    violations: results.violations,
                    incomplete: results.incomplete,
                },
                null,
                2
            )
        );

        // CHECK 1: the formatter.
        // The formatter does not take axe's raw output. It takes a simplified shape:
        // { id, impact, tags, count, nodes: [{ target, html }] }. I build that here the same way
        // the scanner does, with count being the number of elements axe found.
        const simplified = results.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            tags: v.tags,
            count: v.nodes.length,
            nodes: v.nodes.map((n) => ({ target: n.target, html: n.html })),
        }));
        const formatted = formatViolations(simplified);
        const formattedByRule = new Map(formatted.map((v) => [v.ruleId, v]));

        // CHECK 2: the database (only if a scan ID was given).
        let dbByRule = null;
        let dbScan = null;
        if (scanId) {
            dbScan = await scanRepository.getScanById(scanId);
            if (!dbScan) {
                console.error('No scan found with ID ' + scanId);
                process.exit(1);
            }
            if (dbScan.url !== check.url) {
                console.warn(`Warning: that scan was for ${dbScan.url}, not ${check.url}.`);
            }
            const dbViolations = await scanRepository.getReportViolations(scanId);
            const dbElements = await scanRepository.getReportElements(scanId);

            // Count the stored elements for each violation.
            const elementsPerViolation = new Map();
            for (const e of dbElements) {
                elementsPerViolation.set(e.violation_id, (elementsPerViolation.get(e.violation_id) || 0) + 1);
            }
            dbByRule = new Map(
                dbViolations.map((r) => [
                    r.rule_id,
                    { count: r.affected_count, elements: elementsPerViolation.get(r.id) || 0 },
                ])
            );
        }

        // Build one table row for each rule axe reported.
        const rows = results.violations.map((v) => {
            const f = formattedByRule.get(v.id);
            const d = dbByRule ? dbByRule.get(v.id) : null;
            // the cap of 50 stored elements, so a rule with 60 elements should show 50
            const expected = Math.min(v.nodes.length, MAX_ELEMENTS_STORED);

            const formatterOk = f && f.affectedCount === v.nodes.length && f.elements.length === expected;
            const dbOk = !dbByRule || (d && d.count === v.nodes.length && d.elements === expected);

            return {
                rule: v.id,
                rawElements: v.nodes.length,
                formatterCount: f ? f.affectedCount : 'MISSING',
                formatterElements: f ? f.elements.length : 'MISSING',
                dbCount: dbByRule ? (d ? d.count : 'MISSING') : 'n/a',
                dbElements: dbByRule ? (d ? d.elements : 'MISSING') : 'n/a',
                expectedStored: expected,
                result: formatterOk && dbOk ? 'OK' : 'CHECK',
            };
        });

        // A rule saved in the database that axe did not report this time would also need a look.
        if (dbByRule) {
            for (const [rule, d] of dbByRule) {
                if (!results.violations.some((v) => v.id === rule)) {
                    rows.push({
                        rule,
                        rawElements: 0,
                        formatterCount: 'n/a',
                        formatterElements: 'n/a',
                        dbCount: d.count,
                        dbElements: d.elements,
                        expectedStored: 0,
                        result: 'EXTRA',
                    });
                }
            }
        }

        console.log(`\n${label}: ${check.url}`);
        console.table(rows);
        const bad = rows.filter((r) => r.result !== 'OK').length;
        console.log(
            `Raw rule types: ${results.violations.length}. Formatter rule types: ${formatted.length}.` +
                (dbByRule ? ` Database rule types: ${dbByRule.size}.` : '')
        );
        console.log(`Rows to check: ${bad}.`);
        console.log(
            `Items axe could not decide (incomplete): raw ${results.incomplete.length}` +
                (dbScan ? `, database ${dbScan.incomplete_count}.` : '.')
        );
        console.log('Raw output saved to ' + file);
    } finally {
        await browser.close();
    }
    process.exit(0);
}

main().catch((err) => {
    console.error('Raw check failed:', err);
    process.exit(1);
});
