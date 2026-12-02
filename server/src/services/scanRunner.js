// ---------------------------------------------------------------
// Scan runner: opens one page in headless Chromium, runs axe-core on it
// and gives back the problems it found. It never touches the database, that is scanService's job.
// ---------------------------------------------------------------

const fs = require('fs');
const puppeteer = require('puppeteer');
const { validateUrl } = require('./urlValidator');
const { formatViolations } = require('./axeFormatter');

const SCAN_TIMEOUT_MS = 90 * 1000; // whole scan has to finish in 90 seconds, then it is stopped
const NAVIGATION_TIMEOUT_MS = 60 * 1000; // loading the page can take 60 seconds at most

// Run the WCAG 2.0, 2.1 and 2.2 rules at levels A and AA only. AAA is not needed for the NZ aim.
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// To save time and memory on the free tier I do not download images, video or fonts.
// axe-core looks at the HTML elements, so the checks still work. Remember: it also means a colour contrast check on a
// background image cannot be decided, so axe lists it as incomplete.
const BLOCKED_RESOURCE_TYPES = ['image', 'media', 'font'];

// Read the axe-core file once, when the server starts, and inject it into each page. The version is pinned in
// package.json so the results stay the same (NFR-03).
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// An error whose message is safe to show to the user. Anything that is not a ScanError gets turned into a general
// message.
class ScanError extends Error {}

// Keep one browser open and reuse it, because starting Chromium is slow. Each scan opens and closes its own page.
let browser = null;

async function getBrowser() {
    if (browser && browser.connected) return browser;
    browser = await puppeteer.launch({
        headless: true,
        // These flags are needed to run Chromium inside a small Docker container (no sandbox, little shared memory,
        // no GPU).
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    });
    return browser;
}

// Closes the browser. Used by the scripts and when the server shuts down.
async function closeBrowser() {
    if (browser) {
        await browser.close().catch(() => {});
        browser = null;
    }
}

// Called for every request the page makes (the page itself, redirects, scripts, stylesheets). This is the SSRF
// protection (NFR-07).
// Each one gets the same checks as the first address, so a public page cannot
// send the server to a private address by redirecting or by loading something from inside the network.
async function handleRequest(request, checkedOrigins) {
    if (BLOCKED_RESOURCE_TYPES.includes(request.resourceType())) {
        return request.abort('blockedbyclient');
    }

    const url = request.url();
    // Pages often use data: and blob: addresses for tiny inline files. They never leave the browser, so they are
    // safe.
    if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
        return request.continue();
    }

    let origin;
    try {
        origin = new URL(url).origin;
    } catch (err) {
        return request.abort('blockedbyclient');
    }

    // Remember the answer for each website, so one scan does not repeat the same DNS lookup hundreds of times.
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
    console.error('Scan failed:', text); // the details stay in the server log, the user only sees the short message
    return 'The page could not be scanned.';
}

// Scans one page. Returns { engineVersion, violations, incompleteCount }.
// Throws a ScanError with a user-friendly message if anything goes wrong.
async function runScan(url) {
    const b = await getBrowser();
    const page = await b.newPage();
    const checkedOrigins = new Map();

    // If the scan takes more than 90 seconds, close the page. That makes any step still
    // waiting throw an error, and then I report it as a timeout.
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        page.close().catch(() => {});
    }, SCAN_TIMEOUT_MS);

    try {
        await page.setViewport({ width: 1280, height: 800 });
        // Tell websites who is visiting by adding AccessLensNZ to the normal browser name.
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

        // Give scripts a moment (1.5 seconds) to finish drawing the page. Without this, pages that build themselves
        // in JavaScript come back almost empty.
        await new Promise((resolve) => setTimeout(resolve, 1500));

        // Put axe-core into the page, then run it there.
        await page.evaluate(axeSource);
        const result = await page.evaluate(async (tags) => {
            // Remember: this function runs inside the web page, not in the server, so it cannot use any variables
            // from outside it (tags is passed in as the second argument).
            const axeResult = await axe.run(document, {
                runOnly: { type: 'tag', values: tags },
                resultTypes: ['violations', 'incomplete'],
            });
            return {
                version: axe.version,
                // incomplete means things axe could not decide, which a person has to check. Only the count is
                // stored.
                incompleteCount: axeResult.incomplete.length,
                violations: axeResult.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    tags: v.tags,
                    count: v.nodes.length, // the true number of affected elements, before cutting the list to 50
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
        // Always clean up, whether the scan worked or not, so pages never pile up in memory.
        clearTimeout(timer);
        await page.close().catch(() => {});
    }
}

module.exports = { runScan, closeBrowser, ScanError };
