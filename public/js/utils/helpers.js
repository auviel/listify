/**
 * Utility functions and helpers
 */
class Helpers {
  /**
   * Generate unique ID
   * @returns {string} Unique ID
   */
  static generateId() {
    return Math.random().toString(36).substr(2, 9);
  }

  /**
   * Format price with currency
   * @param {number} price - Price value
   * @param {string} currency - Currency code
   * @returns {string} Formatted price
   */
  static formatPrice(price, currency = 'CAD') {
    if (currency === 'NGN') {
      return `₦${Math.round(price).toLocaleString()}`;
    } else {
      return `$${price.toFixed(2)}`;
    }
  }

  /**
   * Convert price between currencies
   * @param {number} price - Price value
   * @param {string} fromCurrency - Source currency
   * @param {string} toCurrency - Target currency
   * @param {Object} rates - Exchange rates
   * @returns {number} Converted price
   */
  static convertPrice(price, fromCurrency, toCurrency, rates) {
    if (fromCurrency === toCurrency) return price;
    
    // Convert to CAD first if needed
    let cadPrice = price;
    if (fromCurrency !== 'CAD') {
      cadPrice = price / rates[fromCurrency];
    }
    
    // Convert to target currency
    if (toCurrency === 'CAD') {
      return cadPrice;
    } else {
      return cadPrice * rates[toCurrency];
    }
  }

  /**
   * Debounce function
   * @param {Function} func - Function to debounce
   * @param {number} wait - Wait time in ms
   * @returns {Function} Debounced function
   */
  static debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  /**
   * Throttle function
   * @param {Function} func - Function to throttle
   * @param {number} limit - Time limit in ms
   * @returns {Function} Throttled function
   */
  static throttle(func, limit) {
    let inThrottle;
    return function executedFunction(...args) {
      if (!inThrottle) {
        func.apply(this, args);
        inThrottle = true;
        setTimeout(() => inThrottle = false, limit);
      }
    };
  }

  /**
   * Validate file type
   * @param {File} file - File object
   * @returns {boolean} Is valid image file
   */
  static isValidImageFile(file) {
    const allowedTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/heic',
      'image/heif'
    ];
    
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif'];
    
    const hasValidMimeType = allowedTypes.includes(file.type);
    const hasValidExtension = allowedExtensions.some(ext => 
      file.name.toLowerCase().endsWith(ext)
    );
    
    return hasValidMimeType || hasValidExtension;
  }

  /**
   * Validate file size
   * @param {File} file - File object
   * @param {number} maxSize - Maximum size in bytes
   * @returns {boolean} Is valid size
   */
  static isValidFileSize(file, maxSize = 20 * 1024 * 1024) {
    return file.size <= maxSize;
  }

  /**
   * Format file size
   * @param {number} bytes - File size in bytes
   * @returns {string} Formatted file size
   */
  static formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  /**
   * Copy text to clipboard
   * @param {string} text - Text to copy
   * @returns {Promise<boolean>} Success status
   */
  static async copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    }
  }

  /**
   * Show toast notification
   * @param {string} message - Toast message
   * @param {string} type - Toast type (success, error, warning, info)
   * @param {number} duration - Display duration in ms
   */
  static showToast(message, type = 'info', duration = 3000) {
    const toast = document.getElementById('toast');
    if (!toast) return;

    if (toast._hideTimer) {
      clearTimeout(toast._hideTimer);
      toast._hideTimer = null;
    }

    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.add('show');

    toast._hideTimer = setTimeout(() => {
      toast.classList.remove('show');
      toast._hideTimer = null;
    }, duration);
  }

  /**
   * Sanitize HTML content
   * @param {string} html - HTML string
   * @returns {string} Sanitized HTML
   */
  static sanitizeHtml(html) {
    const div = document.createElement('div');
    div.textContent = html;
    return div.innerHTML;
  }

  /**
   * Escape HTML entities
   * @param {string} text - Text to escape
   * @returns {string} Escaped text
   */
  static escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    
    return text.replace(/[&<>"']/g, m => map[m]);
  }

  /**
   * Parse JSON safely
   * @param {string} json - JSON string
   * @param {*} defaultValue - Default value if parsing fails
   * @returns {*} Parsed JSON or default value
   */
  static parseJSON(json, defaultValue = null) {
    try {
      return JSON.parse(json);
    } catch (error) {
      console.warn('Failed to parse JSON:', error);
      return defaultValue;
    }
  }

  /**
   * Get query parameter value
   * @param {string} name - Parameter name
   * @param {string} url - URL to parse (optional)
   * @returns {string|null} Parameter value
   */
  static getQueryParam(name, url = window.location.href) {
    const urlObj = new URL(url);
    return urlObj.searchParams.get(name);
  }

  /**
   * Set query parameter
   * @param {string} name - Parameter name
   * @param {string} value - Parameter value
   * @param {string} url - URL to modify (optional)
   * @returns {string} Modified URL
   */
  static setQueryParam(name, value, url = window.location.href) {
    const urlObj = new URL(url);
    urlObj.searchParams.set(name, value);
    return urlObj.toString();
  }

  /**
   * Check if element is in viewport
   * @param {Element} element - DOM element
   * @returns {boolean} Is in viewport
   */
  static isInViewport(element) {
    const rect = element.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }

  /**
   * Smooth scroll to element
   * @param {Element|string} target - Target element or selector
   * @param {number} offset - Scroll offset
   */
  static smoothScrollTo(target, offset = 0) {
    const element = typeof target === 'string' ? document.querySelector(target) : target;
    if (!element) return;
    
    const elementPosition = element.getBoundingClientRect().top;
    const offsetPosition = elementPosition + window.pageYOffset - offset;
    
    window.scrollTo({
      top: offsetPosition,
      behavior: 'smooth'
    });
  }
}

// Export for use in other modules
window.Helpers = Helpers;
