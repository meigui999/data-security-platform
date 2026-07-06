const express = require('express');
const { register, login, me, updateUserRole } = require('../controllers/authController');
const auth = require('../middlewares/auth');
const { checkRole } = require('../middlewares/auth');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', auth, me);
router.put('/role', auth, checkRole(['admin']), updateUserRole);

module.exports = router;
