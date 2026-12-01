const express = require('express');
const scanController = require('../controllers/scanController');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.use(requireAuth); // every scan route needs a signed-in user

router.post('/', scanController.submit);
router.get('/:id', scanController.status);
router.get('/:id/report', scanController.report);

module.exports = router;