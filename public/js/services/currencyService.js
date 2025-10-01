/**
 * Currency Service for handling currency conversion and exchange rates
 */
class CurrencyService {
  constructor() {
    this.rates = {
      CAD: 1.0,
      NGN: 550.0 // Fallback rate
    };
    this.baseCurrency = 'CAD';
    this.apiUrl = 'https://api.exchangerate-api.com/v4/latest/CAD';
    this.ratesLoaded = false;
    this.refreshInterval = 30 * 60 * 1000; // 30 minutes
    this.refreshTimer = null;
  }

  /**
   * Initialize currency service
   */
  async initialize() {
    await this.loadLiveRates();
    this.startRefreshTimer();
  }

  /**
   * Load live exchange rates
   */
  async loadLiveRates() {
    try {
      this.updateLoadingState(true);
      
      const response = await fetch(this.apiUrl);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      if (data.rates && data.rates.NGN) {
        this.rates.NGN = data.rates.NGN;
        this.ratesLoaded = true;
        Helpers.showToast('Live currency rates updated', 'success');
      } else {
        throw new Error('Invalid API response');
      }
    } catch (error) {
      console.warn('Failed to load live rates, using fallback rates:', error);
      this.ratesLoaded = false;
      Helpers.showToast('Using offline rates (check internet connection)', 'warning');
    } finally {
      this.updateLoadingState(false);
    }
  }

  /**
   * Refresh exchange rates
   */
  async refreshRates() {
    Helpers.showToast('Refreshing rates...', 'info');
    await this.loadLiveRates();
  }

  /**
   * Start automatic refresh timer
   */
  startRefreshTimer() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
    }
    
    this.refreshTimer = setInterval(() => {
      this.loadLiveRates();
    }, this.refreshInterval);
  }

  /**
   * Stop refresh timer
   */
  stopRefreshTimer() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  /**
   * Convert price between currencies
   * @param {number} price - Price value
   * @param {string} fromCurrency - Source currency
   * @param {string} toCurrency - Target currency
   * @returns {number} Converted price
   */
  convertPrice(price, fromCurrency, toCurrency) {
    return Helpers.convertPrice(price, fromCurrency, toCurrency, this.rates);
  }

  /**
   * Format price with currency symbol
   * @param {number} price - Price value
   * @param {string} currency - Currency code
   * @returns {string} Formatted price
   */
  formatPrice(price, currency = 'CAD') {
    return Helpers.formatPrice(price, currency);
  }

  /**
   * Update all price displays on the page
   * @param {string} currency - Target currency
   */
  updateCurrencyDisplay(currency) {
    const priceElements = [
      'startingBidContent',
      'reservePriceContent', 
      'buyNowPriceContent',
      'regularPriceContent',
      'salePriceContent',
      'wholesalePriceContent',
      'marketValueContent',
      'askingPriceContent',
      'tradeValueContent'
    ];
    
    priceElements.forEach(elementId => {
      const element = document.getElementById(elementId);
      if (element) {
        // First try to get the stored CAD price
        const cadPrice = element.getAttribute('data-cad-price');
        if (cadPrice) {
          // Use stored CAD price for conversion
          const numericPrice = parseFloat(cadPrice);
          const convertedPrice = this.convertPrice(numericPrice, 'CAD', currency);
          const formattedPrice = this.formatPrice(convertedPrice, currency);
          element.textContent = formattedPrice;
        } else if (element.textContent) {
          // Fallback: try to parse current text (for backward compatibility)
          const currentText = element.textContent;
          const priceMatch = currentText.match(/[\d,]+\.?\d*/);
          if (priceMatch) {
            const numericPrice = parseFloat(priceMatch[0].replace(/,/g, ''));
            const convertedPrice = this.convertPrice(numericPrice, 'CAD', currency);
            const formattedPrice = this.formatPrice(convertedPrice, currency);
            element.textContent = formattedPrice;
          }
        }
      }
    });
  }

  /**
   * Update loading state of currency selector
   * @param {boolean} loading - Loading state
   */
  updateLoadingState(loading) {
    const currencySelect = document.getElementById('currencySelect');
    const rateStatus = document.getElementById('rateStatus');
    const rateIcon = document.getElementById('rateIcon');
    
    if (currencySelect) {
      if (loading) {
        currencySelect.style.opacity = '0.6';
        currencySelect.style.cursor = 'wait';
      } else {
        currencySelect.style.opacity = '1';
        currencySelect.style.cursor = 'pointer';
      }
    }
    
    if (rateStatus && rateIcon) {
      rateStatus.className = 'rate-status';
      if (loading) {
        rateStatus.classList.add('loading');
        rateIcon.className = 'fas fa-sync-alt';
      } else if (this.ratesLoaded) {
        rateStatus.classList.add('success');
        rateIcon.className = 'fas fa-check';
      } else {
        rateStatus.classList.add('error');
        rateIcon.className = 'fas fa-exclamation-triangle';
      }
    }
  }

  /**
   * Get current exchange rates
   * @returns {Object} Exchange rates
   */
  getRates() {
    return { ...this.rates };
  }

  /**
   * Check if rates are loaded
   * @returns {boolean} Rates loaded status
   */
  isRatesLoaded() {
    return this.ratesLoaded;
  }

  /**
   * Get supported currencies
   * @returns {Array} Supported currency codes
   */
  getSupportedCurrencies() {
    return Object.keys(this.rates);
  }

  /**
   * Set custom exchange rate
   * @param {string} currency - Currency code
   * @param {number} rate - Exchange rate
   */
  setCustomRate(currency, rate) {
    this.rates[currency] = rate;
  }

  /**
   * Destroy service and cleanup
   */
  destroy() {
    this.stopRefreshTimer();
  }
}

// Export for use in other modules
window.CurrencyService = CurrencyService;
