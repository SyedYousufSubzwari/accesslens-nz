// Controller for scans: reads the request, calls the service, sends the response.
const scanService = require('../services/scanService');
const AppError = require('../utils/AppError');
const { sendError } = require('../utils/respond');
const reportService = require('../services/reportService');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
        // 202 means "accepted": the scan is queued but not finished.
        res.status(202).json({ scan: { id: scan.id, status: scan.status } });
    } catch (err) {
        handleError(res, err);
    }
}

// GET /api/scans/:id  (the browser calls this every 3 seconds while it waits)
async function status(req, res) {
    try {
        // A badly formed ID would make the database throw an error, so we check it first.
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

module.exports = { submit, status, report };