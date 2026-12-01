const express = require('express');
const scanController = require('../controllers/scanController');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.use(requireAuth); // every scan route needs a signed-in user

router.post('/', scanController.submit);
router.get('/:id', scanController.status);
router.get('/:id/report', scanController.report);
router.post('/:id/rescan', scanController.rescan);
router.get('/:id/comparison', scanController.comparison);
router.get('/:id/report.csv', scanController.reportCsv);

module.exports = router;