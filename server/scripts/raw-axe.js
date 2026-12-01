// Experiment 2, completeness check.
// Loads one page, runs axe-core directly, saves the raw output, then shows what our formatter
// keeps. If anything is lost on the way into the report, it shows up as CHECK in the table.
// Usage (from the server folder):  node scripts/raw-axe.js <url> <label>
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const axe = require('axe-core');
const { validateUrl } = require('../src/services/urlValidator');
const { formatViolations } = require('../src/services/axeFormatter');

// The same rule sets the scanner uses.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const MAX_ELEMENTS = 50; // we store at most 50 elements for each violation type (Section 4.4)

async function main() {
    const [rawUrl, label = 'page'] = process.argv.slice(2);
    if (!rawUrl) {
        console.error('Usage: node scripts/raw-axe.js <url> <label>');
        process.exit(1);
    }

    const check = await validateUrl(rawUrl); // the same address check as everywhere else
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
        await page.setBypassCSP(true); // lets us add axe even if the site forbids extra scripts
        await page.goto(check.url, { waitUntil: 'networkidle2', timeout: 60000 });
        await new Promise((resolve) => setTimeout(resolve, 1500)); // let the page settle, like the scanner does

        // Add axe-core to the page, then run it with the same rule sets as the scanner.
        await page.evaluate(axe.source);
        const results = await page.evaluate(
        (tags) => window.axe.run(document, { runOnly: { type: 'tag', values: tags } }),
        TAGS
        );

        // Save everything axe found, untouched.
        fs.mkdirSync('batch-data', { recursive: true });
        const file = path.join('batch-data', `raw-${label}.json`);
        fs.writeFileSync(
        file,
        JSON.stringify({ url: check.url, axeVersion: axe.version, violations: results.violations, incomplete: results.incomplete }, null, 2)
        );

        // Run the same raw results through our formatter, which is what feeds the database.
        const stored = formatViolations(results.violations);
        if (!Array.isArray(stored)) {
        console.error('formatViolations did not return a list. Paste axeFormatter.js and I will adjust this script.');
        process.exit(1);
        }

        // Compare rule by rule: element counts, and the cap of 50 stored elements.
        const storedByRule = new Map(stored.map((v) => [v.ruleId, v]));
        const rows = results.violations.map((v) => {
        const s = storedByRule.get(v.id);
        const expectedStored = Math.min(v.nodes.length, MAX_ELEMENTS);
        const storedElements = s && Array.isArray(s.elements) ? s.elements.length : null;
        const ok = s && s.affectedCount === v.nodes.length && storedElements === expectedStored;
        return {
            rule: v.id,
            rawElements: v.nodes.length,
            storedCount: s ? s.affectedCount : 'MISSING',
            storedElements: storedElements === null ? '?' : storedElements,
            expectedStored,
            result: ok ? 'OK' : 'CHECK',
        };
        });
        // A rule the formatter kept that axe never reported would also be a problem.
        for (const s of stored) {
        if (!results.violations.some((v) => v.id === s.ruleId)) {
            rows.push({ rule: s.ruleId, rawElements: 0, storedCount: s.affectedCount, storedElements: '?', expectedStored: 0, result: 'EXTRA' });
        }
        }

        console.log(`\n${label}: ${check.url}`);
        console.table(rows);
        const bad = rows.filter((r) => r.result !== 'OK').length;
        console.log(`Raw rule types: ${results.violations.length}. Stored rule types: ${stored.length}. Rows to check: ${bad}.`);
        console.log(`Items axe could not decide (incomplete): ${results.incomplete.length}.`);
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