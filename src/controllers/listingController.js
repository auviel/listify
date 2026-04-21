/* eslint-disable no-console */
const OpenAIService = require('../services/openaiService');
const HealthService = require('../services/healthService');
const ClaudeService = require('../services/claudeService');
const ImageService = require('../services/imageService');
const config = require('../config');
const Logger = require('../utils/logger');

/**
 * Listing Controller for handling product listing generation
 */
class ListingController {
  constructor () {
    this.openaiService = new OpenAIService();
    this.healthService = new HealthService();
    this.claudeService = new ClaudeService();
    this.imageService = new ImageService();
  }

  /**
   * Generate product listing
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next function
   */
  async generateListing (req, res, next) {
    const startTime = Date.now();
    const requestId = this.generateRequestId();

    try {
      // Debug logging for troubleshooting
      Logger.debug('Request received:', {
        requestId,
        filesCount: req.files ? req.files.length : 0,
        businessType: req.body.businessType,
        hasAiPrompt: !!req.body.aiPrompt,
        hasAdditionalNotes: !!req.body.additionalNotes,
        selectedModel: req.body.aiModel || 'auto',
        fileNames: req.files ? req.files.map(f => f.originalname) : [],
        fileDetails: req.files
          ? req.files.map(f => ({
            name: f.originalname,
            size: f.size,
            type: f.mimetype,
            fieldname: f.fieldname
          }))
          : []
      });

      // Validate request
      if (!req.files || req.files.length === 0) {
        Logger.warn('No files received');
        return res.status(400).json({
          success: false,
          error: 'No images uploaded',
          requestId,
          timestamp: new Date().toISOString()
        });
      }

      // Process images
      Logger.debug(`Processing ${req.files.length} images`);
      Logger.debug(`Blob storage status: enabled=${config.blob.enabled}, token=${!!config.blob.token}`);

      let processedImages;
      try {
        processedImages = await this.imageService.processImages(req.files);
        Logger.debug(`Processed ${processedImages.length} images successfully`);
        Logger.debug('Processed image details:', processedImages.map(img => ({
          type: img.type,
          hasImageUrl: !!img.image_url,
          urlLength: img.image_url?.url?.length || 0,
          isBlobUrl: img.image_url?.url?.startsWith('https://') || false
        })));
      } catch (imageError) {
        Logger.error(`Image processing failed: ${imageError.message}`);
        return res.status(413).json({
          success: false,
          error: 'Image processing failed. Please try with smaller images or compress them before uploading.',
          details: imageError.message,
          requestId,
          timestamp: new Date().toISOString()
        });
      }

      // Get business type
      const businessType = req.businessType || 'auction';

      // Generate listing using appropriate service
      let result;
      const selectedModel = req.body.aiModel || 'auto';

      if (businessType === 'health') {
        // Use Health Service (Claude) for health/pharmaceutical products
        try {
          result = await this.healthService.generateListing(
            processedImages,
            req.body.aiPrompt,
            req.body.additionalNotes,
            selectedModel
          );
        } catch (healthError) {
          console.error(`[${requestId}] Health service error:`, healthError);
          return res.status(500).json({
            success: false,
            error: 'Health analysis service error',
            details: healthError.message,
            requestId,
            timestamp: new Date().toISOString()
          });
        }
      } else if (selectedModel === 'claude-3-5-haiku' || selectedModel === 'claude-3-5-sonnet') {
        // Use Claude Service when a Claude model is selected
        try {
          result = await this.claudeService.generateListing(
            processedImages,
            businessType,
            req.body.aiPrompt,
            req.body.additionalNotes,
            selectedModel
          );
        } catch (claudeError) {
          console.error(`[${requestId}] Claude service error:`, claudeError);
          return res.status(500).json({
            success: false,
            error: 'Claude analysis service error',
            details: claudeError.message,
            requestId,
            timestamp: new Date().toISOString()
          });
        }
      } else {
        // Use OpenAI Service for other business types and models
        result = await this.openaiService.generateListing(
          processedImages,
          businessType,
          req.body.aiPrompt,
          req.files, // Pass original files for fallback filename extraction
          req.body.additionalNotes, // Pass additional notes
          selectedModel // Pass selected model
        );
      }

      // Calculate processing time
      const processingTime = Date.now() - startTime;
      // console.log(`[${requestId}] Request completed in ${processingTime}ms`);

      // Return success response
      res.json({
        success: true,
        data: result.data,
        usage: result.usage,
        requestId,
        processingTime,
        businessType,
        imageCount: req.files.length
      });
    } catch (error) {
      // console.error(`[${requestId}] Error generating listing:`, error);
      const processingTime = Date.now() - startTime;
      // Handle specific errors
      if (error.message.includes('timeout')) {
        return res.status(408).json({
          success: false,
          error: 'Request timeout. The AI analysis is taking too long. Please try with fewer or smaller images.',
          requestId,
          processingTime,
          timestamp: new Date().toISOString()
        });
      }

      if (error.message.includes('quota')) {
        return res.status(429).json({
          success: false,
          error: 'API quota exceeded. Please try again later.',
          requestId,
          processingTime,
          timestamp: new Date().toISOString()
        });
      }

      if (error.message.includes('rate limit')) {
        return res.status(429).json({
          success: false,
          error: 'Rate limit exceeded. Please wait a moment before trying again.',
          requestId,
          processingTime,
          timestamp: new Date().toISOString()
        });
      }

      // Generic error response
      res.status(500).json({
        success: false,
        error: 'Error generating listing. Please try again.',
        details: config.server.env === 'development' ? error.message : undefined,
        requestId,
        processingTime,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Generate product listing from blob URLs (bypasses Vercel payload limits)
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Express next function
   */
  async generateListingFromBlobs (req, res, next) {
    const startTime = Date.now();
    const requestId = this.generateRequestId();

    try {
      // Debug logging for troubleshooting
      Logger.debug('Blob URL request received:', {
        requestId,
        blobUrls: req.body.blobUrls || [],
        businessType: req.body.businessType,
        hasAiPrompt: !!req.body.aiPrompt,
        hasAdditionalNotes: !!req.body.additionalNotes,
        selectedModel: req.body.aiModel || 'auto'
      });

      // Validate request
      if (!req.body.blobUrls || !Array.isArray(req.body.blobUrls) || req.body.blobUrls.length === 0) {
        Logger.warn('No blob URLs received');
        return res.status(400).json({
          success: false,
          error: 'No blob URLs provided',
          requestId,
          timestamp: new Date().toISOString()
        });
      }

      // Convert blob URLs to image format for AI processing
      const processedImages = req.body.blobUrls.map(url => ({
        type: 'image_url',
        image_url: { url }
      }));

      Logger.debug(`Processing ${processedImages.length} blob URLs`);
      Logger.debug('Blob URL details:', processedImages.map(img => ({
        type: img.type,
        hasImageUrl: !!img.image_url,
        urlLength: img.image_url?.url?.length || 0,
        isBlobUrl: img.image_url?.url?.startsWith('https://') || false
      })));

      // Get business type
      const businessType = req.body.businessType || 'auction';

      // Generate listing using appropriate service
      let result;
      const selectedModel = req.body.aiModel || 'auto';

      if (businessType === 'health') {
        // Use Health Service (Claude) for health/pharmaceutical products
        try {
          result = await this.healthService.generateListing(
            processedImages,
            req.body.aiPrompt,
            req.body.additionalNotes,
            selectedModel
          );
        } catch (healthError) {
          console.error(`[${requestId}] Health service error:`, healthError);
          return res.status(500).json({
            success: false,
            error: 'Health analysis service error',
            details: healthError.message,
            requestId,
            timestamp: new Date().toISOString()
          });
        }
      } else if (selectedModel === 'claude-3-5-haiku' || selectedModel === 'claude-3-5-sonnet') {
        try {
          result = await this.claudeService.generateListing(
            processedImages,
            businessType,
            req.body.aiPrompt,
            req.body.additionalNotes,
            selectedModel
          );
        } catch (claudeError) {
          console.error(`[${requestId}] Claude service error:`, claudeError);
          return res.status(500).json({
            success: false,
            error: 'Claude analysis service error',
            details: claudeError.message,
            requestId,
            timestamp: new Date().toISOString()
          });
        }
      } else {
        // Use OpenAI Service (default)
        try {
          result = await this.openaiService.generateListing(
            processedImages,
            businessType,
            req.body.aiPrompt,
            req.body.additionalNotes,
            selectedModel
          );
        } catch (openaiError) {
          console.error(`[${requestId}] OpenAI service error:`, openaiError);
          return res.status(500).json({
            success: false,
            error: 'AI analysis service error',
            details: openaiError.message,
            requestId,
            timestamp: new Date().toISOString()
          });
        }
      }

      // Calculate processing time
      const processingTime = Date.now() - startTime;
      Logger.info(`[${requestId}] Listing generated successfully in ${processingTime}ms`);

      // Return successful response
      res.json({
        success: true,
        data: result,
        requestId,
        processingTime,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      const processingTime = Date.now() - startTime;
      Logger.error(`[${requestId}] Listing generation failed after ${processingTime}ms:`, error);

      res.status(500).json({
        success: false,
        error: 'Failed to generate listing',
        details: error.message,
        requestId,
        processingTime,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get signed upload URL for direct blob upload (now backed by Cloudflare R2)
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  async getBlobUploadUrl (req, res) {
    try {
      const { filename, contentType } = req.body;

      if (!filename || !contentType) {
        return res.status(400).json({
          success: false,
          error: 'Filename and contentType are required'
        });
      }

      // Generate a unique filename
      const timestamp = Date.now();
      const fileExtension = filename.split('.').pop() || 'jpg';
      const uniqueFilename = `auviel-${timestamp}-${Math.random().toString(36).substr(2, 9)}.${fileExtension}`;

      if (!config.r2.enabled) {
        return res.status(500).json({
          success: false,
          error: 'R2 storage is not configured on the server'
        });
      }

      // Create signed upload URL using Cloudflare R2 (S3-compatible)
      const { getPresignedUploadUrl } = require('../services/r2Service');

      const url = await getPresignedUploadUrl(uniqueFilename, contentType);

      res.json({
        success: true,
        url,
        filename: uniqueFilename
      });
    } catch (error) {
      Logger.error('Error creating blob upload URL:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create upload URL',
        details: error.message
      });
    }
  }

  /**
   * Get health status
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  getHealth (req, res) {
    const health = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      environment: config.server.env,
      version: process.env.npm_package_version || '2.4.0',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      config: {
        openai: {
          configured: !!config.openai.apiKey,
          model: config.openai.model
        },
        storage: {
          r2: {
            enabled: config.r2.enabled,
            bucket: config.r2.bucketName,
            hasPublicBaseUrl: !!config.r2.publicBaseUrl
          },
          legacyBlob: {
            enabled: config.blob.enabled
          }
        },
        upload: {
          maxFileSize: config.upload.maxFileSize,
          maxFiles: config.upload.maxFiles,
          allowedTypes: config.upload.allowedTypes
        }
      }
    };

    res.json(health);
  }

  /**
   * Get API information
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  getApiInfo (req, res) {
    const apiInfo = {
      name: 'Listify by Auviel API',
      version: process.env.npm_package_version || '2.4.0',
      description: 'AI-powered product listing generation service',
      endpoints: {
        'POST /api/generate': 'Generate product listing from images',
        'GET /api/health': 'Get service health status',
        'GET /api/info': 'Get API information'
      },
      supportedBusinessTypes: ['auction', 'ecommerce', 'autos'],
      supportedImageFormats: config.upload.allowedTypes,
      maxFileSize: config.upload.maxFileSize,
      maxFiles: config.upload.maxFiles,
      rateLimit: {
        windowMs: config.rateLimit.windowMs,
        max: config.rateLimit.max
      },
      storage: {
        r2: {
          enabled: config.r2.enabled,
          bucket: config.r2.bucketName,
          publicBaseUrl: config.r2.publicBaseUrl || null
        },
        legacyBlob: {
          enabled: config.blob.enabled
        }
      }
    };

    res.json(apiInfo);
  }

  /**
   * Generate unique request ID
   * @returns {string} Request ID
   */
  generateRequestId () {
    return Math.random().toString(36).substr(2, 9);
  }
}

module.exports = ListingController;
