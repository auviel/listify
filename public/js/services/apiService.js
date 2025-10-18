/**
 * API Service for handling all API communications
 */
class ApiService {
  constructor () {
    this.baseURL = '/api';
    this.timeout = 180000; // 3 minutes
  }

  /**
   * Compress image to reduce file size
   * @param {File} file - Image file to compress
   * @param {number} maxSizeMB - Maximum size in MB
   * @returns {Promise<File>} Compressed image file
   */
  async compressImage(file, maxSizeMB = 4) {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const img = new Image();
      
      img.onload = () => {
        // Calculate new dimensions to fit within maxSizeMB
        const maxSizeBytes = maxSizeMB * 1024 * 1024;
        let { width, height } = img;
        
        // If file is already small enough, return as is
        if (file.size <= maxSizeBytes) {
          resolve(file);
          return;
        }
        
        // Calculate compression ratio needed
        const compressionRatio = Math.sqrt(maxSizeBytes / file.size);
        width = Math.floor(width * compressionRatio);
        height = Math.floor(height * compressionRatio);
        
        // Set canvas dimensions
        canvas.width = width;
        canvas.height = height;
        
        // Draw and compress
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob((blob) => {
          const compressedFile = new File([blob], file.name, {
            type: file.type,
            lastModified: Date.now()
          });
          resolve(compressedFile);
        }, file.type, 0.8); // 80% quality
      };
      
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Generate product listing
   * @param {FormData} formData - Form data with images and options
   * @returns {Promise<Object>} API response
   */
  async generateListing (formData) {
    // Compress images before sending
    const compressedFormData = new FormData();
    
    // Copy all non-file fields
    for (const [key, value] of formData.entries()) {
      if (value instanceof File) {
        // Compress image files
        const compressedFile = await this.compressImage(value, 4); // 4MB limit
        compressedFormData.append(key, compressedFile);
      } else {
        compressedFormData.append(key, value);
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${this.baseURL}/generate`, {
        method: 'POST',
        body: compressedFormData,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await this.handleErrorResponse(response);
        throw new Error(errorData.error || 'Failed to generate listing');
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      throw this.handleRequestError(error);
    }
  }

  /**
   * Get health status
   * @returns {Promise<Object>} Health status
   */
  async getHealth () {
    try {
      const response = await fetch(`${this.baseURL}/health`);
      return await response.json();
    } catch (error) {
      throw new Error('Failed to get health status');
    }
  }

  /**
   * Get API information
   * @returns {Promise<Object>} API information
   */
  async getApiInfo () {
    try {
      const response = await fetch(`${this.baseURL}/info`);
      return await response.json();
    } catch (error) {
      throw new Error('Failed to get API information');
    }
  }

  /**
   * Handle error responses
   * @param {Response} response - Fetch response object
   * @returns {Promise<Object>} Error data
   */
  async handleErrorResponse (response) {
    let errorData;

    try {
      // Clone the response to avoid consuming the body stream
      const responseClone = response.clone();
      errorData = await responseClone.json();
    } catch (parseError) {
      // Handle non-JSON responses
      try {
        const textResponse = await response.text();
        if (response.status === 413) {
          errorData = {
            error: 'Image too large. Please try with a smaller image or compress it before uploading.'
          };
        } else {
          errorData = {
            error: `Server error (${response.status}): ${textResponse || 'Unknown error'}`
          };
        }
      } catch (textError) {
        // If both JSON and text parsing fail, provide a generic error
        if (response.status === 413) {
          errorData = {
            error: 'Image too large. Please try with a smaller image or compress it before uploading.'
          };
        } else {
          errorData = {
            error: `Server error (${response.status}): Unable to parse response`
          };
        }
      }
    }

    return errorData;
  }

  /**
   * Handle request errors
   * @param {Error} error - Request error
   * @returns {Error} Processed error
   */
  handleRequestError (error) {
    if (error.name === 'AbortError') {
      return new Error('Request timeout. The analysis is taking too long. Please try with fewer or smaller images.');
    }

    if (error.message.includes('timeout')) {
      return new Error('Request timeout. Please try with smaller images or fewer images.');
    }

    if (error.message.includes('quota')) {
      return new Error('API quota exceeded. Please try again later.');
    }

    if (error.message.includes('rate limit')) {
      return new Error('Too many requests. Please wait a moment before trying again.');
    }

    return error;
  }

  /**
   * Create FormData for image upload
   * @param {Array} images - Array of image files
   * @param {string} businessType - Business type
   * @param {string} aiPrompt - Custom AI prompt
   * @returns {FormData} Form data object
   */
  createFormData (images, businessType = 'auction', aiPrompt = null) {
    const formData = new FormData();

    images.forEach((image) => {
      formData.append('images', image);
    });

    formData.append('businessType', businessType);

    if (aiPrompt) {
      formData.append('aiPrompt', aiPrompt);
    }

    return formData;
  }
}

// Export for use in other modules
window.ApiService = ApiService;
