const config = require('../config');

/**
 * Validation middleware for API endpoints
 */
class ValidationMiddleware {
  /**
   * Validate file uploads
   */
  static validateFileUpload (req, res, next) {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No images uploaded',
        timestamp: new Date().toISOString()
      });
    }

    // Validate file count
    if (req.files.length > config.upload.maxFiles) {
      return res.status(400).json({
        success: false,
        error: `Too many files. Maximum is ${config.upload.maxFiles} files.`,
        timestamp: new Date().toISOString()
      });
    }

    // Validate each file
    const invalidFiles = [];
    req.files.forEach((file, index) => {
      // Check file size
      if (file.size > config.upload.maxFileSize) {
        invalidFiles.push({
          index,
          name: file.originalname,
          reason: `File too large (${(file.size / (1024 * 1024)).toFixed(2)}MB). Maximum is ${config.upload.maxFileSize / (1024 * 1024)}MB.`
        });
        return;
      }

      // Check file type
      const hasValidMimeType = config.upload.allowedTypes.includes(file.mimetype);
      const hasValidExtension = config.upload.allowedExtensions.some(ext =>
        file.originalname.toLowerCase().endsWith(ext)
      );

      if (!hasValidMimeType && !hasValidExtension) {
        invalidFiles.push({
          index,
          name: file.originalname,
          reason: 'Invalid file type. Only image files (PNG, JPEG, GIF, WebP, HEIC) are allowed.'
        });
      }
    });

    if (invalidFiles.length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Invalid files detected',
        details: invalidFiles,
        timestamp: new Date().toISOString()
      });
    }

    next();
  }

  /**
   * Validate business type
   */
  static validateBusinessType (req, res, next) {
    const validTypes = ['auction', 'ecommerce', 'autos', 'health'];
    const businessType = req.body.businessType || 'auction';

    if (!validTypes.includes(businessType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid business type',
        details: `Valid types are: ${validTypes.join(', ')}`,
        timestamp: new Date().toISOString()
      });
    }

    req.businessType = businessType;
    next();
  }

  /**
   * Validate API key
   */
  static validateApiKey (req, res, next) {
    if (!config.openai.apiKey) {
      return res.status(500).json({
        success: false,
        error: 'OpenAI API key not configured',
        timestamp: new Date().toISOString()
      });
    }

    next();
  }

  /**
   * Validate request body size
   */
  static validateBodySize (req, res, next) {
    const contentLength = parseInt(req.get('content-length') || '0');
    const maxSize = config.upload.maxFileSize * config.upload.maxFiles;

    if (contentLength > maxSize) {
      return res.status(413).json({
        success: false,
        error: 'Request too large',
        details: `Maximum request size is ${maxSize / (1024 * 1024)}MB`,
        timestamp: new Date().toISOString()
      });
    }

    next();
  }

  /**
   * Sanitize input data
   */
  static sanitizeInput (req, res, next) {
    // Sanitize business type
    if (req.body.businessType) {
      req.body.businessType = req.body.businessType.toLowerCase().trim();
    }

    // Sanitize other string inputs
    const stringFields = ['aiPrompt', 'description', 'title'];
    stringFields.forEach(field => {
      if (req.body[field] && typeof req.body[field] === 'string') {
        req.body[field] = req.body[field].trim();
      }
    });

    next();
  }

  /**
   * Validate image processing requirements
   */
  static validateImageProcessing (req, res, next) {
    // Check if Sharp is available for image processing
    try {
      require('sharp');
      req.hasSharp = true;
    } catch (error) {
      req.hasSharp = false;
      // console.warn('Sharp not available, using fallback compression');
    }

    next();
  }

  /**
   * Validate currency parameter
   */
  static validateCurrency (req, res, next) {
    const currency = req.query.currency || req.body.currency;

    if (currency && !config.currency.supported.includes(currency.toUpperCase())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid currency',
        details: `Supported currencies are: ${config.currency.supported.join(', ')}`,
        timestamp: new Date().toISOString()
      });
    }

    req.currency = currency ? currency.toUpperCase() : config.currency.default;
    next();
  }
}

module.exports = ValidationMiddleware;
