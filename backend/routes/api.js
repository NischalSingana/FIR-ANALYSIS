const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const firController = require('../controllers/firController');
const insightsController = require('../controllers/insightsController');
const mapController = require('../controllers/mapController');
const jurisdictionController = require('../controllers/jurisdictionPsController');

// Multer Storage Configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

const authController = require('../controllers/authController');

// ================ Authentication ================
router.post('/auth/login', authController.login);

// ================ FIR Upload ================
router.post('/upload', upload.single('file'), firController.uploadFIR);

// ================ Accidents CRUD ================
router.get('/accidents', firController.getAccidents);
router.get('/accidents/:id', firController.getAccidentById);
router.get('/accidents/:id/pdf', firController.downloadFIR);
router.delete('/accidents/:id', firController.deleteAccident);

// ================ Stats & Search ================
router.get('/stats', firController.getStats);
router.get('/search', firController.searchAccidents);
router.get('/trends', firController.getTrends);

// ================ AI Insights ================
router.get('/insights', insightsController.getInsights);
router.post('/insights/custom', insightsController.getCustomInsights);
router.get('/insights/history', insightsController.getInsightsHistory);
router.get('/trends/analysis', insightsController.getTrendAnalysis);

// ================ Jurisdictions ================
router.get('/jurisdictions', jurisdictionController.getJurisdictionsSummary);
router.get('/jurisdictions/hierarchy', jurisdictionController.getJurisdictionHierarchy);
router.get('/jurisdictions/exclusive-summary', jurisdictionController.getExclusiveSummary);
router.get('/jurisdictions/:area/insights', jurisdictionController.getJurisdictionInsights);
router.get('/areas/:area/insights', jurisdictionController.getAreaInsights);

// ================ Map & Geocoding ================
router.get('/map/locations', mapController.getMapLocations);
router.get('/map/heatmap', mapController.getHeatmapData);
router.post('/map/geocode', mapController.geocodeAndStore);
router.post('/map/geocode-all', mapController.geocodeAll);

// ================ Bulk Processing from R2 ================
router.get('/bulk/list', firController.listR2FIRs);
router.post('/bulk/process', firController.bulkProcessFromR2);
router.post('/bulk/stop', firController.stopBulkProcess);

module.exports = router;
