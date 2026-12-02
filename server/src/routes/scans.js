// Scan routes. :id is the scan ID. Each path is different, so the order here does not matter.

const express = require('express');
const scanController = require('../controllers/scanController');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.use(requireAuth); // every scan route needs a signed-in user, so I check it once here and not on each line

// Start a new scan
router.post('/', scanController.submit);
// Status of one scan (the waiting screen asks this every 3 seconds)
router.get('/:id', scanController.status);
// The finished report
router.get('/:id/report', scanController.report);
// Scan the same page again, with this scan as the baseline
router.post('/:id/rescan', scanController.rescan);
// What changed between a scan and its rescan
router.get('/:id/comparison', scanController.comparison);
// The report as a CSV download
router.get('/:id/report.csv', scanController.reportCsv);

module.exports = router;
