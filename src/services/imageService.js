const { put } = require('@vercel/blob');
const config = require('../config');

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
      // console.log('✅ Sharp image processing available');
    } catch (error) {
      // console.warn('⚠️ Sharp not available, using fallback compression');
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
      console.log('Processing image:', file.originalname, 'Size:', file.size);
      
      // Try to upload to Vercel Blob Storage first
      if (config.blob.enabled) {
        console.log('Attempting blob storage upload...');
        const imageUrl = await this.uploadToBlobStorage(file);
        console.log('Blob storage success:', imageUrl);
        return {
          type: 'image_url',
          image_url: { url: imageUrl }
        };
      } else {
        console.log('Blob storage disabled, using base64 compression...');
        // Fallback to base64 compression
        const compressedBuffer = await this.compressImage(file.buffer);
        console.log('Base64 compression success, size:', compressedBuffer.length);
        return {
          type: 'image_url',
          image_url: {
            url: `data:image/jpeg;base64,${compressedBuffer.toString('base64')}`
          }
        };
      }
    } catch (error) {
      console.error('Image processing failed:', error);
      console.log('Using final fallback to base64 without compression...');
      // Final fallback to base64 without compression
      const fallbackUrl = `data:image/jpeg;base64,${file.buffer.toString('base64')}`;
      console.log('Fallback base64 size:', fallbackUrl.length);
      return {
        type: 'image_url',
        image_url: {
          url: fallbackUrl
        }
      };
    }
  }

  /**
   * Upload image to Vercel Blob Storage
   * @param {Object} file - File object
   * @returns {Promise<string>} Image URL
   */
  async uploadToBlobStorage (file) {
    if (!config.blob.token) {
      throw new Error('Blob storage not configured');
    }

    const timestamp = Date.now();
    const fileExtension = file.originalname.split('.').pop() || 'jpg';
    const filename = `auviel-${timestamp}-${Math.random().toString(36).substr(2, 9)}.${fileExtension}`;

    const blob = await put(filename, file.buffer, {
      access: 'public',
      token: config.blob.token,
      contentType: file.mimetype
    });

    // console.log(`Image uploaded to blob storage: ${blob.url}`);
    return blob.url;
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
