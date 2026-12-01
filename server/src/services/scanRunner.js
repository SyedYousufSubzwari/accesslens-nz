// ---------------------------------------------------------------
// Scan runner: opens one page in headless Chromium, runs axe-core on it
// and returns the problems found. It never touches the database.
// ---------------------------------------------------------------

const fs = require('fs');
const puppeteer = require('puppeteer');
const { validateUrl } = require('./urlValidator');
const { formatViolations } = require('./axeFormatter');

const SCAN_TIMEOUT_MS = 90 * 1000;        // the whole scan must finish within 90 seconds
const NAVIGATION_TIMEOUT_MS = 60 * 1000;  // loading the page may take at most 60 seconds

// Run the WCAG 2.0, 2.1 and 2.2 rules at levels A and AA.
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// To save time and memory on the free tier we do not download images, video or fonts.
// axe-core looks at the HTML elements, so the checks still work.
const BLOCKED_RESOURCE_TYPES = ['image', 'media', 'font'];

// We read the axe-core file once, when the server starts, and inject it into each page.
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// An error whose message is safe and simple enough to show to the user.
class ScanError extends Error {}

// We keep ONE browser open and reuse it, because starting Chromium is slow.
let browser = null;

async function getBrowser() {
    if (browser && browser.connected) return browser;
    browser = await puppeteer.launch({
        headless: true,
        // These flags are needed to run Chromium inside a small container.
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    return browser;
}

// Closes the browser. Used by scripts and when the server shuts down.
async function closeBrowser() {
    if (browser) {
        await browser.close().catch(() => {});
        browser = null;
    }
    }

    // Called for EVERY request the page makes (the page itself, redirects, scripts, stylesheets).
    // We check each one with the same rules as the first address, so a public page cannot
    // send us to a private address by redirecting or by loading something from inside our network.
    async function handleRequest(request, checkedOrigins) {
    if (BLOCKED_RESOURCE_TYPES.includes(request.resourceType())) {
        return request.abort('blockedbyclient');
    }

    const url = request.url();
    // Pages often use data: and blob: addresses for tiny inline files. They never leave the browser.
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
        return request.continue();
    }

    let origin;
    try {
        origin = new URL(url).origin;
    } catch (err) {
        return request.abort('blockedbyclient');
    }

    // We remember the answer for each website, so one scan does not repeat the same DNS lookup hundreds of times.
    let allowed = checkedOrigins.get(origin);
    if (allowed === undefined) {
        const verdict = await validateUrl(url);
        allowed = verdict.ok;
        checkedOrigins.set(origin, allowed);
    }

    return allowed ? request.continue() : request.abort('blockedbyclient');
}

// Turns a technical browser error into a short message a business owner can understand.
function friendlyMessage(err) {
    const text = err.message || '';
    if (text.includes('ERR_NAME_NOT_RESOLVED')) return 'We could not find that website.';
    if (text.includes('ERR_BLOCKED_BY_CLIENT')) return 'That address is not a public website.';
    if (text.includes('ERR_CERT')) return 'The website has a security certificate problem.';
    if (err.name === 'TimeoutError') return 'The page took too long to load.';
    console.error('Scan failed:', text); // the details stay in our log
    return 'The page could not be scanned.';
}

// Scans one page. Returns { engineVersion, violations, incompleteCount }.
// Throws a ScanError with a user-friendly message if anything goes wrong.
async function runScan(url) {
    const b = await getBrowser();
    const page = await b.newPage();
    const checkedOrigins = new Map();

    // If the scan takes more than 90 seconds, close the page. That makes any step still
    // waiting throw an error, and we report the timeout.
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        page.close().catch(() => {});
    }, SCAN_TIMEOUT_MS);

    try {
        await page.setViewport({ width: 1280, height: 800 });
        // We tell websites who we are, by adding our name to the normal browser name.
        const userAgent = await b.userAgent();
        await page.setUserAgent(userAgent + ' AccessLensNZ/1.0');

        await page.setRequestInterception(true);
        page.on('request', (request) => {
        handleRequest(request, checkedOrigins).catch(() => {
            // If the page closed while we were deciding, there is nothing left to do.
        });
        });

        const response = await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
        if (response && response.status() >= 400) {
        throw new ScanError(`The page returned an error (status ${response.status()}).`);
        }

        // Give scripts a moment to finish drawing the page.
        await new Promise((resolve) => setTimeout(resolve, 1500));

        // Put axe-core into the page, then run it there.
        await page.evaluate(axeSource);
        const result = await page.evaluate(async (tags) => {
        // This function runs INSIDE the web page, not in our server.
        const axeResult = await axe.run(document, {
            runOnly: { type: 'tag', values: tags },
            resultTypes: ['violations', 'incomplete'],
        });
        return {
            version: axe.version,
            // 'incomplete' = things axe could not decide, which a person must check.
            incompleteCount: axeResult.incomplete.length,
            violations: axeResult.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            tags: v.tags,
            count: v.nodes.length, // the true number of affected elements
            nodes: v.nodes.slice(0, 50).map((n) => ({ target: n.target, html: n.html.slice(0, 500) })),
            })),
        };
        }, AXE_TAGS);

        return {
        engineVersion: result.version,
        violations: formatViolations(result.violations),
        incompleteCount: result.incompleteCount,
        };
    } catch (err) {
        if (timedOut) throw new ScanError('The scan took longer than 90 seconds and was stopped.');
        if (err instanceof ScanError) throw err;
        throw new ScanError(friendlyMessage(err));
    } finally {
        // Always clean up, whether the scan worked or not.
        clearTimeout(timer);
        await page.close().catch(() => {});
    }
}

module.exports = { runScan, closeBrowser, ScanError };