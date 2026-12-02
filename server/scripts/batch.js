// Batch tool (FR-16). Reads a list of URLs, scans each one (several times if I ask),
// and writes two CSV files for the experiments:
//   <name>-scans.csv       one row per scan: status, timings, counts
//   <name>-violations.csv  one row per violation found, with score, band and rank
//
// Note to self: it does not run the scans itself. It puts them in the queue (the scans table) through
// the same repository the web app uses, and the worker on Render runs them.
// That way the timings are the real ones from the deployed tool, which is what E1 needs.
//
// Usage (from the server folder). PowerShell eats the double dash after npm run, so I call node directly:
//   node scripts/batch.js batch-data/urls.csv --runs 10 --site https://YOUR-SERVICE.onrender.com
// reads server/.env (DATABASE_URL and the optional settings below). Remember: this points at the Neon database,
// the same one Render uses, so batch scans really do land in the live data.
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const scanRepository = require('../src/repositories/scanRepository');
const userRepository = require('../src/repositories/userRepository');
const { validateUrl } = require('../src/services/urlValidator');
const { cell } = require('../src/services/csvExport'); // same safe cell function the CSV download uses

// The account the batch scans belong to. Register it once on the live site, then it gets found here by email.
const BATCH_USER_EMAIL = process.env.BATCH_USER_EMAIL || 'batch@example.nz';

const POLL_MS = 2000; // how often to check on a scan
const GIVE_UP_MS = 5 * 60 * 1000; // stop waiting for one scan after 5 minutes (a normal scan takes seconds)
const KEEP_AWAKE_MS = 4 * 60 * 1000; // Render sleeps after 15 minutes, so ping well before that

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Seconds between two timestamps, to 2 decimals. Empty if either is missing. This is how queue_wait_s, scan_s and
// total_s are worked out.
function seconds(from, to) {
    if (!from || !to) return '';
    return ((new Date(to) - new Date(from)) / 1000).toFixed(2);
}

// Reads the command line: the file name, then --runs, --site and --out. --site falls back to RENDER_URL in .env.
function readArguments(argv) {
    const args = { file: null, runs: 1, site: process.env.RENDER_URL || null, out: null };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--runs') args.runs = Number(argv[++i]);
        else if (argv[i] === '--site') args.site = argv[++i];
        else if (argv[i] === '--out') args.out = argv[++i];
        else if (!args.file) args.file = argv[i];
    }
    return args;
}

// Reads the URL list. One site per line: url,label (the label is optional).
// Empty lines, lines starting with # and a header line that starts with "url" are skipped.
function readUrlFile(file) {
    // strip the BOM Excel can add at the start of the file
    const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const sites = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        if (/^url\s*(,|$)/i.test(line)) continue;

        const comma = line.indexOf(',');
        const url = comma === -1 ? line : line.slice(0, comma).trim();
        let label = comma === -1 ? '' : line.slice(comma + 1).trim();
        if (!label) {
            try {
                label = new URL(url).hostname; // no label given, so use the site name
            } catch {
                label = url;
            }
        }
        sites.push({ url, label });
    }
    return sites;
}

// Asks the deployed site for /health and times the answer.
// The first call after a quiet spell is the cold start time (Experiment 1).
async function pingSite(site) {
    const started = Date.now();
    const response = await fetch(site.replace(/\/$/, '') + '/health', {
        signal: AbortSignal.timeout(120000), // a cold start can take a minute or more, so allow up to 2 minutes
    });
    return { ok: response.ok, status: response.status, seconds: (Date.now() - started) / 1000 };
}

// Checks on a scan every 2 seconds until it finishes or I give up.
async function waitForScan(scanId) {
    const deadline = Date.now() + GIVE_UP_MS;
    let scan = await scanRepository.getScanById(scanId);
    while (scan.status !== 'complete' && scan.status !== 'failed' && Date.now() < deadline) {
        await sleep(POLL_MS);
        scan = await scanRepository.getScanById(scanId);
    }
    return scan;
}

// Starts a CSV file with a header row. The BOM at the start helps Excel read it as UTF-8.
function startCsv(file, headers) {
    fs.writeFileSync(file, '\uFEFF' + headers.map(cell).join(',') + '\r\n');
}

// Adds one row to a CSV file. It writes after every scan, so a crash never loses the earlier results.
function appendRow(file, values) {
    fs.appendFileSync(file, values.map(cell).join(',') + '\r\n');
}

async function main() {
    const args = readArguments(process.argv.slice(2));
    if (!args.file || !Number.isInteger(args.runs) || args.runs < 1 || !args.site || !/^https?:\/\//.test(args.site)) {
        console.error(
            'Usage: node scripts/batch.js <urls.csv> --runs <number> --site https://your-service.onrender.com'
        );
        process.exit(1);
    }

    const sites = readUrlFile(args.file);
    if (sites.length === 0) {
        console.error('No URLs found in ' + args.file);
        process.exit(1);
    }

    const user = await userRepository.findByEmail(BATCH_USER_EMAIL);
    if (!user) {
        console.error(`No account for ${BATCH_USER_EMAIL}. Register it on the site first.`);
        process.exit(1);
    }

    console.log('Make sure your local server is stopped, or your laptop will steal scans from Render.');

    // Wake the deployed site and note how long it took. If it was asleep this is the cold start time for E1.
    console.log('Contacting ' + args.site + ' ...');
    const wake = await pingSite(args.site);
    console.log(`Server answered /health with ${wake.status} after ${wake.seconds.toFixed(1)} s.`);
    if (!wake.ok) {
        console.error('The health check failed, so the worker may not be running. Stopping.');
        process.exit(1);
    }

    // From now on keep the site awake while the batch runs, so only the first scan sees a cold start.
    const keepAwake = setInterval(() => pingSite(args.site).catch(() => {}), KEEP_AWAKE_MS);

    // Output files go in server/batch-data/ unless --out says otherwise. That folder is in .gitignore, because it is
    // just data.
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const prefix = args.out || path.join('batch-data', 'results-' + stamp);
    fs.mkdirSync(path.dirname(prefix), { recursive: true });
    const scansFile = prefix + '-scans.csv';
    const violationsFile = prefix + '-violations.csv';

    startCsv(scansFile, [
        'label',
        'url',
        'run',
        'scan_id',
        'status',
        'error_message',
        'queued_at',
        'started_at',
        'completed_at',
        'queue_wait_s',
        'scan_s',
        'total_s',
        'engine_version',
        'rule_types',
        'total_affected',
        'incomplete_count',
    ]);
    startCsv(violationsFile, [
        'label',
        'url',
        'run',
        'scan_id',
        'rank',
        'rule_id',
        'impact',
        'wcag_criterion',
        'affected_count',
        'priority_score',
        'priority_band',
        'effort_band',
    ]);

    const totalScans = sites.length * args.runs;
    let done = 0;
    let completed = 0;
    let failed = 0;
    const scanTimes = [];

    // One scan at a time, in order. Each site is scanned runs times in a row.
    for (const site of sites) {
        const check = await validateUrl(site.url); // same address check as the web app (SSRF protection)

        for (let run = 1; run <= args.runs; run++) {
            done++;
            const tag = `[${done}/${totalScans}] ${site.label} run ${run}:`;

            // An address that is not allowed gets recorded as failed, and the batch carries on (UC-11, 2a).
            if (!check.ok) {
                failed++;
                appendRow(scansFile, [site.label, site.url, run, '', 'failed', 'URL not allowed: ' + check.reason]);
                console.log(`${tag} skipped. ${check.reason}`);
                continue;
            }

            // Add the scan to the queue. This skips the web rate limit because it calls the repository directly, so
            // the 10 an hour does not apply here.
            const queued = await scanRepository.createScan({ userId: user.id, url: check.url });
            const scan = await waitForScan(queued.id);

            // If I gave up waiting, the scan is still queued or running. Record that as it is, do not call it a
            // failure.
            const finished = scan.status === 'complete' || scan.status === 'failed';
            const status = finished ? scan.status : 'gave_up_waiting';
            const error = finished ? scan.error_message : 'The batch stopped waiting after 5 minutes.';

            const ruleRows = scan.status === 'complete' ? await scanRepository.getReportViolations(scan.id) : [];

            appendRow(scansFile, [
                site.label,
                site.url,
                run,
                scan.id,
                status,
                error || '',
                scan.queued_at && new Date(scan.queued_at).toISOString(),
                scan.started_at && new Date(scan.started_at).toISOString(),
                scan.completed_at && new Date(scan.completed_at).toISOString(),
                seconds(scan.queued_at, scan.started_at),
                seconds(scan.started_at, scan.completed_at),
                seconds(scan.queued_at, scan.completed_at),
                scan.engine_version || '',
                ruleRows.length,
                scan.total_affected ?? '',
                scan.incomplete_count ?? '',
            ]);

            // One row per violation. The rows come sorted by score, so the position is the rank (E2 uses this to
            // check the order is the same every run).
            ruleRows.forEach((v, index) => {
                appendRow(violationsFile, [
                    site.label,
                    site.url,
                    run,
                    scan.id,
                    index + 1,
                    v.rule_id,
                    v.impact,
                    v.wcag_criterion,
                    v.affected_count,
                    v.priority_score,
                    v.priority_band,
                    v.effort_band,
                ]);
            });

            if (scan.status === 'complete') {
                completed++;
                scanTimes.push(Number(seconds(scan.started_at, scan.completed_at)));
                console.log(
                    `${tag} complete in ${seconds(scan.started_at, scan.completed_at)} s (${ruleRows.length} rule types, ${scan.total_affected} affected)`
                );
            } else {
                failed++;
                console.log(`${tag} ${status}. ${error}`);
            }
        }
    }

    clearInterval(keepAwake);

    const mean = scanTimes.length ? (scanTimes.reduce((a, b) => a + b, 0) / scanTimes.length).toFixed(1) : 'n/a';
    console.log('');
    console.log(`Done. ${totalScans} scans: ${completed} complete, ${failed} not complete.`);
    console.log(`Success rate: ${((completed / totalScans) * 100).toFixed(1)}%. Mean scan time: ${mean} s.`);
    console.log('Wrote ' + scansFile);
    console.log('Wrote ' + violationsFile);
    process.exit(0); // closes the database connection too, otherwise the script hangs
}

main().catch((err) => {
    console.error('Batch failed:', err);
    process.exit(1);
});
