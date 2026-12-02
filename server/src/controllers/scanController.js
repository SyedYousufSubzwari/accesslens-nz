// Controller for scans. Same job as the auth one: read the request, call a service, send the answer.
const scanService = require('../services/scanService');
const AppError = require('../utils/AppError');
const { sendError } = require('../utils/respond');
const reportService = require('../services/reportService');
const comparisonService = require('../services/comparisonService');
const { reportToCsv } = require('../services/csvExport');

// A scan ID has to look like a UUID. Without this check Postgres throws an error on a made up ID and the user gets a
// 500 instead of a 404.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Same idea as in authController: errors I expect keep their message, anything else becomes a general 500.
function handleError(res, err) {
    if (err instanceof AppError) {
        return sendError(res, err.status, err.code, err.message);
    }
    console.error('Unexpected error:', err);
    return sendError(res, 500, 'SERVER_ERROR', 'Something went wrong. Please try again.');
}

// POST /api/scans  { "url": "https://..." }
async function submit(req, res) {
    try {
        const scan = await scanService.submitScan(req.user.id, req.body.url);
        // Status 202 means accepted: the scan is queued but not finished yet.
        res.status(202).json({ scan: { id: scan.id, status: scan.status } });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/scans/:id  (the browser calls this every 3 seconds while it waits)
async function status(req, res) {
    try {
        // Check the shape of the ID first (see UUID_PATTERN above).
        if (!UUID_PATTERN.test(req.params.id)) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        const scan = await scanService.getScanStatus(req.params.id, req.user.id);
        if (!scan) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        res.json({ scan });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/scans/:id/report  (the report page calls this once the scan is complete)
async function report(req, res) {
    try {
        if (!UUID_PATTERN.test(req.params.id)) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        const result = await reportService.getReport(req.params.id, req.user.id);
        if (!result) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        res.json({ report: result });
    } catch (err) {
        handleError(res, err); // a NOT_READY error becomes a 409 with a clear message
    }
}

// POST /api/scans/:id/rescan  (scan the same page again, using scan :id as the baseline)
async function rescan(req, res) {
    try {
        if (!UUID_PATTERN.test(req.params.id)) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        const scan = await scanService.submitRescan(req.user.id, req.params.id);
        if (!scan) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        res.status(202).json({ scan: { id: scan.id, status: scan.status } });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/scans/:id/comparison  (for a rescan: what was fixed, what remains, what is new)
async function comparison(req, res) {
    try {
        if (!UUID_PATTERN.test(req.params.id)) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        const result = await comparisonService.getComparison(req.params.id, req.user.id);
        if (!result) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        res.json({ comparison: result });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/scans/:id/report.csv  (downloads the report as a spreadsheet file)
async function reportCsv(req, res) {
    try {
        if (!UUID_PATTERN.test(req.params.id)) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        const report = await reportService.getReport(req.params.id, req.user.id);
        if (!report) {
            return sendError(res, 404, 'NOT_FOUND', 'We could not find that scan.');
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        // attachment makes the browser download the file instead of opening it.
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="accesslens-report-${report.scanId.slice(0, 8)}.csv"`
        );
        res.send(reportToCsv(report));
    } catch (err) {
        handleError(res, err);
    }
}

module.exports = { submit, status, report, rescan, comparison, reportCsv };
