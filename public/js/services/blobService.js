/**
 * Blob Service for direct uploads to Vercel Blob Storage
 */
class BlobService {
  constructor () {
    this.baseURL = '/api';
  }

  /**
   * Upload file directly to Vercel Blob Storage
   * @param {File} file - File to upload
   * @returns {Promise<string>} Blob URL
   */
  async uploadToBlob (file) {
    try {
      // Create a signed URL for direct upload
      const response = await fetch(`${this.baseURL}/blob/upload-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to get upload URL: ${response.status}`);
      }

      const { url } = await response.json();

      // Upload file directly to blob storage
      const uploadResponse = await fetch(url, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type
        }
      });

      if (!uploadResponse.ok) {
        throw new Error(`Failed to upload to blob storage: ${uploadResponse.status}`);
      }

      // Return the blob URL (remove query parameters)
      return url.split('?')[0];
    } catch (error) {
      console.error('Blob upload failed:', error);
      throw error;
    }
  }

  /**
   * Upload multiple files to blob storage
   * @param {File[]} files - Array of files to upload
   * @returns {Promise<string[]>} Array of blob URLs
   */
  async uploadMultipleToBlob (files) {
    const uploadPromises = files.map(file => this.uploadToBlob(file));
    return Promise.all(uploadPromises);
  }

  /**
   * Generate listing from blob URLs
   * @param {string[]} blobUrls - Array of blob URLs
   * @param {string} businessType - Business type
   * @param {string} aiPrompt - Custom AI prompt
   * @param {string} additionalNotes - Additional notes
   * @param {string} aiModel - AI model to use
   * @returns {Promise<Object>} API response
   */
  async generateListingFromBlobs (blobUrls, businessType = 'auction', aiPrompt = null, additionalNotes = null, aiModel = 'auto') {
    try {
      const response = await fetch(`${this.baseURL}/generate-from-blobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          blobUrls,
          businessType,
          aiPrompt,
          additionalNotes,
          aiModel
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate listing');
      }

      return await response.json();
    } catch (error) {
      console.error('Error generating listing from blobs:', error);
      throw error;
    }
  }
}

// Export for use in other modules
window.BlobService = BlobService;
