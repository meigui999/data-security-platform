const express = require('express');
const auth = require('../middlewares/auth');
const { checkPermission } = require('../middlewares/auth');
const auditLogger = require('../middlewares/auditLogger');
const {
  getAssets,
  createAsset,
  updateAsset,
  deleteAsset,
  exportAssets
} = require('../controllers/assetController');

const router = express.Router();

router.use(auth);
router.get('/', checkPermission('view'), getAssets);
router.post('/', checkPermission('edit'), auditLogger, createAsset);
router.put('/:id', checkPermission('edit'), auditLogger, updateAsset);
router.delete('/:id', checkPermission('delete'), auditLogger, deleteAsset);
router.get('/export', checkPermission('export'), auditLogger, exportAssets);

module.exports = router;
