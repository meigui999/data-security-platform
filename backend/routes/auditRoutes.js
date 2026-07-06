const express = require('express');
const auth = require('../middlewares/auth');
const { checkRole } = require('../middlewares/auth');
const { getAuditLogs, getLoginLogs, getOperationLogs, getDataAccessLogs, getPermissionLogs } = require('../controllers/auditController');

const router = express.Router();

router.get('/', auth, checkRole(['admin', 'auditor']), getAuditLogs);
router.get('/login', auth, checkRole(['admin', 'auditor']), getLoginLogs);
router.get('/operation', auth, checkRole(['admin', 'auditor']), getOperationLogs);
router.get('/data-access', auth, checkRole(['admin', 'auditor']), getDataAccessLogs);
router.get('/permission', auth, checkRole(['admin', 'auditor']), getPermissionLogs);

module.exports = router;
