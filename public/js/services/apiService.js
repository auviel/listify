/**
 * API Service for handling all API communications
 */
class ApiService {
  constructor() {
    this.baseURL = '/api';
    this.timeout = 180000; // 3 minutes
  }

  /**
   * Generate product listing
   * @param {FormData} formData - Form data with images and options
   * @returns {Promise<Object>} API response
   */
  async generateListing(formData) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(`${this.baseURL}/generate`, {
        method: 'POST',
        body: formData,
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
  async getHealth() {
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
  async getApiInfo() {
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
  async handleErrorResponse(response) {
    try {
      return await response.json();
    } catch (parseError) {
      // Handle non-JSON responses
      const textResponse = await response.text();
      if (response.status === 413) {
        return {
          error: 'Image too large. Please try with a smaller image or compress it before uploading.'
        };
      } else {
        return {
          error: `Server error (${response.status}): ${textResponse || 'Unknown error'}`
        };
      }
    }
  }

  /**
   * Handle request errors
   * @param {Error} error - Request error
   * @returns {Error} Processed error
   */
  handleRequestError(error) {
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
  createFormData(images, businessType = 'auction', aiPrompt = null) {
    const formData = new FormData();
    
    console.log('Creating FormData with:', {
      imagesCount: images.length,
      businessType,
      hasAiPrompt: !!aiPrompt,
      imageDetails: images.map(img => ({ name: img.name, size: img.size, type: img.type }))
    });
    
    images.forEach((image, index) => {
      console.log(`Adding image ${index + 1}:`, { name: image.name, size: image.size, type: image.type });
      formData.append('images', image);
    });
    
    formData.append('businessType', businessType);
    
    if (aiPrompt) {
      formData.append('aiPrompt', aiPrompt);
    }
    
    // Verify FormData contents - count images manually
    let imageCount = 0;
    for (let [key, value] of formData.entries()) {
      if (key === 'images') {
        imageCount++;
      }
    }
    
    console.log('FormData verification:', {
      businessType: formData.get('businessType'),
      imagesCount: imageCount,
      aiPrompt: formData.get('aiPrompt')
    });
    
    return formData;
  }
}

// Export for use in other modules
window.ApiService = ApiService;
