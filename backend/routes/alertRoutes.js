const express = require('express');
const auth = require('../middlewares/auth');
const { checkRole } = require('../middlewares/auth');
const { getUnhandledAlerts, resolveAlert } = require('../controllers/alertController');

const router = express.Router();

router.get('/', auth, checkRole(['admin']), getUnhandledAlerts);
router.put('/:id/resolve', auth, checkRole(['admin']), resolveAlert);

module.exports = router;
