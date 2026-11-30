const express = require('express');
const {
  getBackendHealth,
  getDatabaseHealth
} = require('../controllers/health.controller');

const router = express.Router();

router.get('/', getBackendHealth);
router.get('/database', getDatabaseHealth);

module.exports = router;
