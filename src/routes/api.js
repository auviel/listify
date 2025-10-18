const express = require('express');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const ListingController = require('../controllers/listingController');
const ValidationMiddleware = require('../middleware/validation');
const ErrorHandler = require('../middleware/errorHandler');
const config = require('../config');

const router = express.Router();
const listingController = new ListingController();

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: config.upload.maxFileSize,
    files: config.upload.maxFiles
  },
  fileFilter: (req, file, cb) => {
    const hasValidMimeType = config.upload.allowedTypes.includes(file.mimetype);
    const hasValidExtension = config.upload.allowedExtensions.some(ext =>
      file.originalname.toLowerCase().endsWith(ext)
    );

    if (hasValidMimeType || hasValidExtension) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (PNG, JPEG, GIF, WebP, HEIC) are allowed!'), false);
    }
  }
});

// Rate limiting for generate endpoint
const generateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: config.rateLimit.message,
  standardHeaders: true,
  legacyHeaders: false
});

/**
 * @route POST /api/generate
 * @desc Generate product listing from uploaded images
 * @access Public
 */
router.post('/generate',
  generateLimiter,
  upload.array('images', config.upload.maxFiles),
  ValidationMiddleware.validateFileUpload,
  ValidationMiddleware.validateBusinessType,
  ValidationMiddleware.validateApiKey,
  ValidationMiddleware.sanitizeInput,
  ValidationMiddleware.validateImageProcessing,
  (req, res, next) => listingController.generateListing(req, res, next)
);

/**
 * @route POST /api/generate-from-blobs
 * @desc Generate product listing from blob URLs (bypasses Vercel payload limits)
 * @access Public
 */
router.post('/generate-from-blobs',
  generateLimiter,
  ValidationMiddleware.validateBusinessType,
  ValidationMiddleware.validateApiKey,
  ValidationMiddleware.sanitizeInput,
  (req, res, next) => listingController.generateListingFromBlobs(req, res, next)
);

/**
 * @route GET /api/health
 * @desc Get service health status
 * @access Public
 */
router.get('/health', (req, res) => listingController.getHealth(req, res));

/**
 * @route POST /api/blob/upload-url
 * @desc Get signed upload URL for direct blob upload
 * @access Public
 */
router.post('/blob/upload-url', (req, res) => listingController.getBlobUploadUrl(req, res));

/**
 * @route GET /api/info
 * @desc Get API information
 * @access Public
 */
router.get('/info', (req, res) => listingController.getApiInfo(req, res));

// Error handling middleware for this router
router.use(ErrorHandler.handle);

module.exports = router;
