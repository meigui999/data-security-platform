const express = require('express');
const auth = require('../middlewares/auth');
const { checkPermission } = require('../middlewares/auth');
const { getComplianceCheck } = require('../controllers/complianceController');

const router = express.Router();

router.use(auth);
router.get('/check', checkPermission('audit'), getComplianceCheck);

module.exports = router;
