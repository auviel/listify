const config = require('../config');

/**
 * Centralized error handling middleware
 */
class ErrorHandler {
  /**
   * Handle different types of errors
   */
  static handle (error, req, res, next) {
    // console.error('Error occurred:', {
    //   message: error.message,
    //   stack: error.stack,
    //   url: req.url,
    //   method: req.method,
    //   ip: req.ip,
    //   userAgent: req.get('User-Agent'),
    //   timestamp: new Date().toISOString()
    // });

    // Handle specific error types
    if (error.name === 'ValidationError') {
      return ErrorHandler.handleValidationError(error, req, res);
    }

    if (error.name === 'MulterError') {
      return ErrorHandler.handleMulterError(error, req, res);
    }

    if (error.code === 'ENOENT') {
      return ErrorHandler.handleFileNotFoundError(error, req, res);
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return ErrorHandler.handleFileSizeError(error, req, res);
    }

    if (error.code === 'LIMIT_FILE_COUNT') {
      return ErrorHandler.handleFileCountError(error, req, res);
    }

    if (error.message && error.message.includes('timeout')) {
      return ErrorHandler.handleTimeoutError(error, req, res);
    }

    if (error.code === 'insufficient_quota') {
      return ErrorHandler.handleQuotaError(error, req, res);
    }

    if (error.code === 'rate_limit_exceeded') {
      return ErrorHandler.handleRateLimitError(error, req, res);
    }

    if (error.code === 'invalid_api_key') {
      return ErrorHandler.handleApiKeyError(error, req, res);
    }

    // Default error handler
    return ErrorHandler.handleGenericError(error, req, res);
  }

  /**
   * Handle validation errors
   */
  static handleValidationError (error, req, res) {
    const statusCode = 400;
    const message = 'Validation failed';
    const details = error.details || error.message;

    return res.status(statusCode).json({
      success: false,
      error: message,
      details: config.server.env === 'development' ? details : undefined,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle Multer file upload errors
   */
  static handleMulterError (error, req, res) {
    let statusCode = 400;
    let message = 'File upload error';

    switch (error.code) {
    case 'LIMIT_FILE_SIZE':
      statusCode = 413;
      message = `File too large. Maximum size is ${config.upload.maxFileSize / (1024 * 1024)}MB.`;
      break;
    case 'LIMIT_FILE_COUNT':
      statusCode = 413;
      message = `Too many files. Maximum is ${config.upload.maxFiles} files.`;
      break;
    case 'LIMIT_UNEXPECTED_FILE':
      message = 'Unexpected field in file upload.';
      break;
    default:
      message = error.message || 'File upload error';
    }

    return res.status(statusCode).json({
      success: false,
      error: message,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle file not found errors
   */
  static handleFileNotFoundError (error, req, res) {
    return res.status(404).json({
      success: false,
      error: 'File not found',
      details: config.server.env === 'development' ? error.message : undefined,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle file size errors
   */
  static handleFileSizeError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(413).json({
      success: false,
      error: `File too large. Maximum size is ${config.upload.maxFileSize / (1024 * 1024)}MB.`,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle file count errors
   */
  static handleFileCountError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(413).json({
      success: false,
      error: `Too many files. Maximum is ${config.upload.maxFiles} files.`,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle timeout errors
   */
  static handleTimeoutError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(408).json({
      success: false,
      error: 'Request timeout. Please try again with smaller images or fewer images.',
      details: config.server.env === 'development' ? error.message : undefined,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle API quota errors
   */
  static handleQuotaError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(429).json({
      success: false,
      error: 'API quota exceeded. Please try again later.',
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle rate limit errors
   */
  static handleRateLimitError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(429).json({
      success: false,
      error: 'Rate limit exceeded. Please wait a moment before trying again.',
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle API key errors
   */
  static handleApiKeyError (error, req, res) {
    if (error) {
      // Handle error if needed
    }
    return res.status(401).json({
      success: false,
      error: 'Invalid API key. Please check your configuration.',
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle generic errors
   */
  static handleGenericError (error, req, res) {
    const statusCode = error.statusCode || 500;
    const message = error.message || 'Internal server error';

    return res.status(statusCode).json({
      success: false,
      error: message,
      details: config.server.env === 'development' ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle 404 errors
   */
  static handleNotFound (req, res) {
    return res.status(404).json({
      success: false,
      error: 'Route not found',
      path: req.path,
      method: req.method,
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = ErrorHandler;
