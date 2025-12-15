/* eslint-disable no-console */
const config = require('../config');
const Logger = require('../utils/logger');
const { uploadBufferToR2 } = require('./r2Service');

/**
 * Image Processing Service
 */
class ImageService {
  constructor () {
    this.sharp = null;
    this.initializeSharp();
  }

  /**
   * Initialize Sharp for image processing
   */
  initializeSharp () {
    try {
      this.sharp = require('sharp');
      Logger.success('Sharp image processing available');

      // Test WebP support
      this.testWebPSupport();
    } catch (error) {
      Logger.warn('Sharp not available, using fallback compression');
    }
  }

  /**
   * Test WebP support in Sharp
   */
  testWebPSupport () {
    try {
      // Create a small test buffer to check WebP support
      const testBuffer = Buffer.from('test');
      this.sharp(testBuffer).webp();
      Logger.success('WebP support available in Sharp');
    } catch (error) {
      Logger.warn('WebP support not available in Sharp:', error.message);
    }
  }

  /**
   * Process uploaded images
   * @param {Array} files - Array of uploaded files
   * @returns {Promise<Array>} Processed image data
   */
  async processImages (files) {
    const processedImages = [];

    for (const file of files) {
      try {
        // Upload to blob storage or compress locally
        const imageData = await this.processImage(file);
        processedImages.push(imageData);
      } catch (error) {
        // console.error(`Failed to process image ${file.originalname}:`, error);
        throw new Error(`Failed to process image: ${file.originalname}`);
      }
    }

    return processedImages;
  }

  /**
   * Process a single image
   * @param {Object} file - Uploaded file object
   * @returns {Promise<Object>} Processed image data
   */
  async processImage (file) {
    try {
      Logger.debug(`Processing image: ${file.originalname}, type: ${file.mimetype}, size: ${file.size}`);
      Logger.debug(`Blob storage enabled (legacy): ${config.blob.enabled}, token configured: ${!!config.blob.token}`);
      Logger.debug(`R2 storage enabled: ${config.r2.enabled}, bucket: ${config.r2.bucketName}`);

      // Check if it's a WebP file and handle it specially
      if (file.mimetype === 'image/webp' || file.originalname.toLowerCase().endsWith('.webp')) {
        Logger.debug('WebP image detected, using special handling');

        // For WebP files, try to convert to JPEG for better compatibility
        if (this.sharp) {
          try {
            const jpegBuffer = await this.sharp(file.buffer)
              .jpeg({ quality: 85 })
              .toBuffer();

            Logger.debug(`WebP converted to JPEG: ${file.size} -> ${jpegBuffer.length} bytes`);

            // Use the converted JPEG buffer
            file.buffer = jpegBuffer;
            file.mimetype = 'image/jpeg';
          } catch (conversionError) {
            console.warn('WebP to JPEG conversion failed, using original:', conversionError.message);
          }
        } else {
          console.warn('Sharp not available for WebP conversion, using original WebP');
          // For WebP files without Sharp, we'll use the original file
          // The OpenAI API should handle WebP files directly
        }
      }

      // Try to upload to Cloudflare R2 Storage first
      if (config.r2.enabled) {
        Logger.debug('Attempting to upload to R2 storage...');
        try {
          const imageUrl = await this.uploadToBlobStorage(file);
          Logger.debug(`Successfully uploaded to R2 storage: ${imageUrl}`);
          return {
            type: 'image_url',
            image_url: { url: imageUrl }
          };
        } catch (blobError) {
          Logger.warn(`R2 storage upload failed: ${blobError.message}`);
          Logger.debug('Falling back to base64 compression...');
          // Fall through to base64 fallback
        }
      } else {
        Logger.debug('R2 storage not enabled, using base64 compression...');
      }

      // Fallback to base64 compression
      const compressedBuffer = await this.compressImage(file.buffer);
      return {
        type: 'image_url',
        image_url: {
          url: `data:${file.mimetype};base64,${compressedBuffer.toString('base64')}`
        }
      };
    } catch (error) {
      console.error(`Image processing failed for ${file.originalname}:`, error);

      // Final fallback to base64 without compression
      const fallbackUrl = `data:${file.mimetype || 'image/jpeg'};base64,${file.buffer.toString('base64')}`;
      return {
        type: 'image_url',
        image_url: {
          url: fallbackUrl
        }
      };
    }
  }

  /**
   * Upload image to Cloudflare R2 Storage
   * @param {Object} file - File object
   * @returns {Promise<string>} Image URL
   */
  async uploadToBlobStorage (file) {
    if (!config.r2.enabled) {
      throw new Error('R2 storage not configured - missing credentials');
    }

    const timestamp = Date.now();
    const fileExtension = file.originalname.split('.').pop() || 'jpg';
    const filename = `auviel-${timestamp}-${Math.random().toString(36).substr(2, 9)}.${fileExtension}`;

    Logger.debug(`Uploading to R2 storage: ${filename}, size: ${file.size} bytes`);

    try {
      const url = await uploadBufferToR2(filename, file.buffer, file.mimetype);
      Logger.debug(`Image uploaded to R2 storage: ${url}`);
      return url;
    } catch (error) {
      Logger.error(`R2 storage upload failed: ${error.message}`);
      throw new Error(`R2 storage upload failed: ${error.message}`);
    }
  }

  /**
   * Compress image using Sharp
   * @param {Buffer} buffer - Image buffer
   * @param {number} maxWidth - Maximum width
   * @param {number} quality - JPEG quality
   * @returns {Promise<Buffer>} Compressed image buffer
   */
  async compressImage (buffer, maxWidth = 1920, quality = 85) {
    if (!this.sharp) {
      // console.log('Sharp not available, returning original buffer');
      return buffer;
    }

    try {
      const compressedBuffer = await this.sharp(buffer)
        .resize(maxWidth, null, {
          withoutEnlargement: true,
          fit: 'inside'
        })
        .jpeg({
          quality,
          progressive: true
        })
        .toBuffer();

      // const reduction = Math.round((1 - compressedBuffer.length / buffer.length) * 100);
      // console.log(`Image compressed: ${buffer.length} -> ${compressedBuffer.length} bytes (${reduction}% reduction)`);

      return compressedBuffer;
    } catch (error) {
      // console.error('Image compression failed:', error);
      return buffer; // Return original if compression fails
    }
  }

  /**
   * Validate image file
   * @param {Object} file - File object
   * @returns {boolean} Is valid image
   */
  validateImage (file) {
    // Check file size
    if (file.size > config.upload.maxFileSize) {
      return false;
    }

    // Check MIME type
    const hasValidMimeType = config.upload.allowedTypes.includes(file.mimetype);

    // Check file extension
    const hasValidExtension = config.upload.allowedExtensions.some(ext =>
      file.originalname.toLowerCase().endsWith(ext)
    );

    return hasValidMimeType || hasValidExtension;
  }

  /**
   * Get image metadata
   * @param {Buffer} buffer - Image buffer
   * @returns {Promise<Object>} Image metadata
   */
  async getImageMetadata (buffer) {
    if (!this.sharp) {
      return { width: 0, height: 0, format: 'unknown' };
    }

    try {
      const metadata = await this.sharp(buffer).metadata();
      return {
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        size: buffer.length
      };
    } catch (error) {
      // console.error('Failed to get image metadata:', error);
      return { width: 0, height: 0, format: 'unknown', size: buffer.length };
    }
  }

  /**
   * Convert HEIC to JPEG
   * @param {Buffer} heicBuffer - HEIC image buffer
   * @returns {Promise<Buffer>} JPEG image buffer
   */
  async convertHeicToJpeg (heicBuffer) {
    if (!this.sharp) {
      throw new Error('Sharp not available for HEIC conversion');
    }

    try {
      return await this.sharp(heicBuffer)
        .jpeg({ quality: 80 })
        .toBuffer();
    } catch (error) {
      // console.error('HEIC conversion failed:', error);
      throw new Error('Failed to convert HEIC image');
    }
  }

  /**
   * Generate thumbnail
   * @param {Buffer} buffer - Image buffer
   * @param {number} size - Thumbnail size
   * @returns {Promise<Buffer>} Thumbnail buffer
   */
  async generateThumbnail (buffer, size = 200) {
    if (!this.sharp) {
      return buffer;
    }

    try {
      return await this.sharp(buffer)
        .resize(size, size, {
          fit: 'cover',
          position: 'center'
        })
        .jpeg({ quality: 70 })
        .toBuffer();
    } catch (error) {
      // console.error('Thumbnail generation failed:', error);
      return buffer;
    }
  }
}

module.exports = ImageService;
