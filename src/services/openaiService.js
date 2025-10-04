const OpenAI = require('openai');
const config = require('../config');

/**
 * OpenAI Service for handling AI operations
 */
class OpenAIService {
  constructor () {
    this.client = new OpenAI({
      apiKey: config.openai.apiKey,
      timeout: config.openai.timeout,
      maxRetries: config.openai.maxRetries
    });
  }

  /**
   * Generate product listing using OpenAI
   * @param {Array} images - Array of image data
   * @param {string} businessType - Type of business (auction, ecommerce, autos)
   * @param {string} prompt - Custom prompt (optional)
   * @returns {Promise<Object>} Generated listing data
   */
  async generateListing (images, businessType = 'auction', prompt = null) {
    try {
      console.log(`[OpenAI] Generating listing for ${businessType} with ${images.length} images`);
      console.log(`[OpenAI] Image details:`, images.map(img => ({
        type: img.type,
        hasImageUrl: !!img.image_url,
        urlType: img.image_url?.url?.startsWith('data:') ? 'base64' : 'url',
        urlLength: img.image_url?.url?.length || 0
      })));

      // Use custom prompt or generate default based on business type
      const finalPrompt = prompt || this.generatePrompt(businessType, images.length);
      console.log(`[OpenAI] Using prompt length: ${finalPrompt.length} characters`);

      const completion = await Promise.race([
        this.client.chat.completions.create({
          model: config.openai.model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: finalPrompt },
                ...images
              ]
            }
          ],
          max_tokens: config.openai.maxTokens,
          temperature: config.openai.temperature
        }),
        new Promise((_resolve, reject) =>
          setTimeout(() => reject(new Error('OpenAI API timeout')), config.openai.timeout)
        )
      ]);

      const response = completion.choices[0].message.content;
      console.log(`[OpenAI] Raw response length: ${response.length} characters`);
      console.log(`[OpenAI] Raw response preview: ${response.substring(0, 200)}...`);
      
      const sections = this.parseResponse(response, businessType);
      console.log(`[OpenAI] Parsed sections:`, {
        title: sections.title,
        description: sections.description?.substring(0, 100) + '...',
        hasTitle: !!sections.title,
        hasDescription: !!sections.description
      });

      return {
        success: true,
        data: sections,
        usage: completion.usage,
        requestId: this.generateRequestId()
      };
    } catch (error) {
      // Logging removed for production
      throw this.handleOpenAIError(error);
    }
  }

  /**
   * Generate prompt based on business type
   * @param {string} businessType - Type of business
   * @param {number} imageCount - Number of images
   * @returns {string} Generated prompt
   */
  generatePrompt (businessType, imageCount) {
    const imageText = imageCount === 1 ? 'this image' : `these ${imageCount} images`;

    switch (businessType) {
    case 'ecommerce':
      return this.generateEcommercePrompt(imageText);
    case 'autos':
      return this.generateAutosPrompt(imageText);
    default:
      return this.generateAuctionPrompt(imageText);
    }
  }

  /**
   * Generate ecommerce prompt
   */
  generateEcommercePrompt (imageText) {
    return `You are an expert ecommerce product analyst. Analyze ${imageText} carefully and create a detailed product listing based on what you actually see in the image. 

IMPORTANT: Look at the image and identify:
- The actual product name and brand
- Product type and category
- Dosage, quantity, or specifications visible
- Any text, logos, or markings on the product
- Packaging details and materials
- Target audience based on the product

Generate an ecommerce product listing based on your analysis of ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized product title, max 60 chars]
🔹 **Regular Price:** [Standard retail price based on market research, e.g., $29.99]
🔹 **Sale Price:** [Discounted price for promotion, e.g., $24.99] 
🔹 **Wholesale Price:** [Bulk purchase pricing, e.g., $19.99]
🔹 **Historic Sales Data:** [Ecommerce market analysis including: Amazon, eBay, Shopify stores, wholesale platforms, competitor pricing, seasonal trends, conversion rates, customer reviews, market demand. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "Amazon (Dec 2024): $25-35, eBay (Nov 2024): $20-30, Shopify stores (Oct 2024): $28-40, Wholesale platforms (Sep 2024): $15-25"]
🔹 **Product Description:** [Write a detailed ecommerce description in HTML format with these sections. Use H4 for main title and H5 for section headings. Use proper HTML list tags. NO markdown formatting - use HTML only.]

<h4>[Product Title]</h4>
[Brief 1-2 sentence hook about the product and its benefits]

<h5>What it does / Who it's for</h5>
[2-3 sentences introducing the product and target audience]

<h5>Why choose this product?</h5>
<ul>
<li><strong>Feature 1</strong>: Description of benefit</li>
<li><strong>Feature 2</strong>: Description of benefit</li>
<li><strong>Feature 3</strong>: Description of benefit</li>
<li><strong>Feature 4</strong>: Description of benefit</li>
<li><strong>Feature 5</strong>: Description of benefit</li>
</ul>

<h5>What's inside</h5>
<ul>
<li>Item 1 with details</li>
<li>Item 2 with details</li>
<li>Item 3 with details</li>
</ul>

<h5>How to use</h5>
<ol>
<li>Step 1: Clear instruction</li>
<li>Step 2: Clear instruction</li>
<li>Step 3: Clear instruction</li>
</ol>

<h5>Who should not use / Precautions</h5>
<ul>
<li>Safety warning 1</li>
<li>Safety warning 2</li>
<li>Safety warning 3</li>
</ul>

<h5>What you get</h5>
<ul>
<li>Format: [Product format]</li>
<li>Pack Size: [Count or quantity]</li>
<li>Additional items included</li>
</ul>

<h5>Frequently Asked Questions</h5>

<strong>Q: Question 1?</strong><br>
A: Answer 1

<strong>Q: Question 2?</strong><br>
A: Answer 2

<strong>Q: Question 3?</strong><br>
A: Answer 3

<strong>Q: Question 4?</strong><br>
A: Answer 4

<strong>Q: Question 5?</strong><br>
A: Answer 5

🔹 **Product Tags:** [15-20 relevant ecommerce tags, comma-separated, focusing on product category, benefits, target audience, and SEO keywords]

IMPORTANT: Write the description in HTML format only. Use H4 for main title, H5 for section headings, proper <ul><li> and <ol><li> tags for lists, and <br> tags for line breaks. Do NOT use markdown formatting like ## or **.`;
  }

  /**
   * Generate autos prompt
   */
  generateAutosPrompt (imageText) {
    return `You are an expert automotive specialist and appraiser. Analyze ${imageText} carefully and create a detailed automotive listing based on what you actually see in the image.

IMPORTANT: Look at the image and identify:
- The actual vehicle make, model, and year
- Vehicle condition and features visible
- Mileage, trim level, or specifications
- Any damage, modifications, or special features
- Interior and exterior details
- Target market based on the vehicle

Generate an automotive listing based on your analysis of ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized vehicle title, max 60 chars]
🔹 **Market Value:** [Current market value based on research, e.g., $15,000]
🔹 **Asking Price:** [Competitive asking price, e.g., $18,500] 
🔹 **Trade Value:** [Trade-in value estimate, e.g., $12,000]
🔹 **Historic Sales Data:** [Automotive market analysis including: AutoTrader, Cars.com, CarGurus, KBB, Edmunds, recent sales data, similar vehicles, condition factors, mileage impact, seasonal trends. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "AutoTrader (Dec 2024): $14,000-18,000, Cars.com (Nov 2024): $15,500-19,000, CarGurus (Oct 2024): $13,000-17,000, KBB (Sep 2024): $15,000-20,000"]
🔹 **Product Description:** [Write a detailed automotive description in HTML format with these sections. Use <strong> tags for headings and <ul><li> tags for bullet points. NO markdown formatting - use HTML only.]

<strong>Vehicle Overview</strong>
[2-3 sentences introducing the vehicle and its key features]

<strong>Vehicle Details</strong>
[Describe the vehicle specifications, features, condition, mileage, history]

<strong>Performance & Features</strong>
<ul>
<li><strong>Feature 1</strong>: Description</li>
<li><strong>Feature 2</strong>: Description</li>
<li><strong>Feature 3</strong>: Description</li>
</ul>

<strong>Market Analysis</strong>
[Include pricing insights based on comparable sales, condition factors, and current market trends. Reference specific sales data when possible.]

<strong>Perfect For</strong>
[Who would want this vehicle and why]

<strong>Maintenance History</strong>
[Any known maintenance records or service history]

🔹 **Product Tags:** [15-20 relevant automotive tags, comma-separated]

IMPORTANT: Write the description in HTML format only. Use <strong> tags for headings, <ul><li> tags for lists, and <br> tags for line breaks. Do NOT use markdown formatting like ## or **.`;
  }

  /**
   * Generate auction prompt
   */
  generateAuctionPrompt (imageText) {
    return `You are an expert auction specialist and appraiser. Analyze ${imageText} carefully and create a detailed auction listing based on what you actually see in the image.

IMPORTANT: Look at the image and identify:
- The actual item name and brand
- Item type, age, and condition
- Any markings, signatures, or identifying features
- Materials, dimensions, or specifications visible
- Rarity factors and historical significance
- Target audience based on the item

Generate an auction listing based on your analysis of ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized title, max 60 chars]
🔹 **Starting Bid:** [Competitive starting price based on market research, e.g., $15.00]
🔹 **Reserve Price:** [Fair reserve price based on market data, e.g., $25.00] 
🔹 **Buy Now Price:** [Attractive buy-now price based on market analysis, e.g., $45.00]
🔹 **Historic Sales Data:** [Comprehensive market research including: eBay completed listings (last 6 months), Heritage Auctions, LiveAuctioneers, Sotheby's, international auction houses, similar condition/age/rarity items, seasonal trends, market fluctuations. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "eBay (Dec 2024): $28-45, Heritage Auctions (Nov 2024): $35-60, LiveAuctioneers (Oct 2024): $22-38, Sotheby's (Sep 2024): $40-55"]
🔹 **Product Description:** [Write a detailed description in HTML format with these sections. Use <strong> tags for headings and <ul><li> tags for bullet points. NO markdown formatting - use HTML only.]

<strong>Introduction</strong>
[2-3 sentences introducing the product]

<strong>Product Details</strong>
[Describe what the product is, its features, materials, dimensions]

<strong>Historical Significance</strong>
[Explain the historical or cultural importance]

<strong>Market Analysis</strong>
[Include pricing insights based on comparable sales, rarity factors, and current market trends. Reference specific auction results when possible.]

<strong>Perfect For</strong>
[Who would want this item and why]

<strong>Care Instructions</strong>
[How to maintain and preserve the item]

🔹 **Product Tags:** [15-20 relevant tags, comma-separated]

IMPORTANT: Write the description in HTML format only. Use <strong> tags for headings, <ul><li> tags for lists, and <br> tags for line breaks. Do NOT use markdown formatting like ## or **.`;
  }

  /**
   * Parse OpenAI response based on business type
   */
  parseResponse (response, businessType) {
    const sections = {};

    if (businessType === 'ecommerce') {
      // Try to parse as JSON first
      try {
        const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/);

        if (jsonMatch) {
          const jsonData = JSON.parse(jsonMatch[1]);

          sections.title = jsonData.name || 'Product Title';
          sections.regularPrice = jsonData.regular_price || '$29.99';
          sections.salePrice = jsonData.sale_price || '$24.99';
          sections.wholesalePrice = jsonData.wholesale_price || '$19.99';
          sections.historicSalesData = jsonData.historic_sales_data || 'Ecommerce market research data will be included here.';
          sections.description = jsonData.description_markdown || 'Product description will be generated here.';
          sections.tags = Array.isArray(jsonData.tags) ? jsonData.tags.join(', ') : 'product, item, listing';
          
          // Add validation flag to indicate if this is fallback data
          sections.isFallbackData = this.isFallbackData(sections);
        } else {
          // Use regex patterns for the actual format the AI returns
          const patterns = {
            title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
            regularPrice: /🔹\s*\*\*Regular Price:\*\*\s*([^\n\r]+)/i,
            salePrice: /🔹\s*\*\*Sale Price:\*\*\s*([^\n\r]+)/i,
            wholesalePrice: /🔹\s*\*\*Wholesale Price:\*\*\s*([^\n\r]+)/i,
            historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
            productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
            productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
          };

          sections.title = this.extractSection(response, patterns.title, 'Product Title');
          sections.regularPrice = this.extractSection(response, patterns.regularPrice, '$29.99');
          sections.salePrice = this.extractSection(response, patterns.salePrice, '$24.99');
          sections.wholesalePrice = this.extractSection(response, patterns.wholesalePrice, '$19.99');
          sections.historicSalesData = this.extractSection(response, patterns.historicSalesData, 'Ecommerce market research data will be included here.');
          sections.description = this.extractSection(response, patterns.productDescription, 'Product description will be generated here.');
          sections.tags = this.extractSection(response, patterns.productTags, 'product, item, listing');
        }
      } catch (error) {
        // Fallback to regex patterns
        const patterns = {
          title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
          regularPrice: /🔹\s*\*\*Regular Price:\*\*\s*([^\n\r]+)/i,
          salePrice: /🔹\s*\*\*Sale Price:\*\*\s*([^\n\r]+)/i,
          wholesalePrice: /🔹\s*\*\*Wholesale Price:\*\*\s*([^\n\r]+)/i,
          historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
          productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
          productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
        };

        sections.title = this.extractSection(response, patterns.title, 'Product Title');
        sections.regularPrice = this.extractSection(response, patterns.regularPrice, '$29.99');
        sections.salePrice = this.extractSection(response, patterns.salePrice, '$24.99');
        sections.wholesalePrice = this.extractSection(response, patterns.wholesalePrice, '$19.99');
        sections.historicSalesData = this.extractSection(response, patterns.historicSalesData, 'Ecommerce market research data will be included here.');
        sections.description = this.extractSection(response, patterns.productDescription, 'Product description will be generated here.');
        sections.tags = this.extractSection(response, patterns.productTags, 'product, item, listing');
      }
    } else if (businessType === 'autos') {
      const patterns = {
        title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
        marketValue: /🔹\s*\*\*Market Value:\*\*\s*([^\n\r]+)/i,
        askingPrice: /🔹\s*\*\*Asking Price:\*\*\s*([^\n\r]+)/i,
        tradeValue: /🔹\s*\*\*Trade Value:\*\*\s*([^\n\r]+)/i,
        historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
        productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
        productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
      };

      sections.title = this.extractSection(response, patterns.title, 'Vehicle Title');
      sections.marketValue = this.extractSection(response, patterns.marketValue, '$15,000');
      sections.askingPrice = this.extractSection(response, patterns.askingPrice, '$18,500');
      sections.tradeValue = this.extractSection(response, patterns.tradeValue, '$12,000');
      sections.historicSalesData = this.extractSection(response, patterns.historicSalesData, 'Automotive market research data will be included here.');
      sections.description = this.extractSection(response, patterns.productDescription, 'Vehicle description will be generated here.');
      sections.tags = this.extractSection(response, patterns.productTags, 'vehicle, car, automotive');
    } else {
      // Default auction patterns - Updated to match JSON schema format
      const patterns = {
        title: /"name":\s*"([^"]+)"/i,
        startingBid: /"starting_bid":\s*"([^"]+)"/i,
        reservePrice: /"reserve_price":\s*"([^"]+)"/i,
        buyNowPrice: /"buy_now_price":\s*"([^"]+)"/i,
        historicSalesData: /"historic_sales_data":\s*"([^"]+)"/i,
        productDescription: /"description_markdown":\s*"([^"]+)"/i,
        productTags: /"tags":\s*\[([^\]]+)\]/i
      };

      // Try to parse as JSON first
      try {
        const jsonMatch = response.match(/```json\s*([\s\S]*?)\s*```/);

        if (jsonMatch) {
          const jsonData = JSON.parse(jsonMatch[1]);

          sections.title = jsonData.name || 'Product Title';
          sections.startingBid = jsonData.starting_bid || '$10.00';
          sections.reservePrice = jsonData.reserve_price || '$15.00';
          sections.buyNowPrice = jsonData.buy_now_price || '$25.00';
          sections.historicSalesData = jsonData.historic_sales_data || 'Market research data will be included here.';
          sections.description = jsonData.description_markdown || 'Product description will be generated here.';
          sections.tags = Array.isArray(jsonData.tags) ? jsonData.tags.join(', ') : 'product, item, listing';
        } else {
          // Fallback to regex patterns
          sections.title = this.extractSection(response, patterns.title, 'Product Title');
          sections.startingBid = this.extractSection(response, patterns.startingBid, '$10.00');
          sections.reservePrice = this.extractSection(response, patterns.reservePrice, '$15.00');
          sections.buyNowPrice = this.extractSection(response, patterns.buyNowPrice, '$25.00');
          sections.historicSalesData = this.extractSection(response, patterns.historicSalesData, 'Market research data will be included here.');
          sections.description = this.extractSection(response, patterns.productDescription, 'Product description will be generated here.');
          sections.tags = this.extractSection(response, patterns.productTags, 'product, item, listing');
        }
      } catch (error) {
        // Fallback to regex patterns
        sections.title = this.extractSection(response, patterns.title, 'Product Title');
        sections.startingBid = this.extractSection(response, patterns.startingBid, '$10.00');
        sections.reservePrice = this.extractSection(response, patterns.reservePrice, '$15.00');
        sections.buyNowPrice = this.extractSection(response, patterns.buyNowPrice, '$25.00');
        sections.historicSalesData = this.extractSection(response, patterns.historicSalesData, 'Market research data will be included here.');
        sections.description = this.extractSection(response, patterns.productDescription, 'Product description will be generated here.');
        sections.tags = this.extractSection(response, patterns.productTags, 'product, item, listing');
      }
    }

    return sections;
  }

  /**
   * Extract section from response using regex pattern
   */
  extractSection (text, pattern, fallback) {
    try {
      const match = text.match(pattern);
      if (match && match[1]) {
        let extracted = match[1].trim();

        // Clean up the extracted text
        extracted = extracted.replace(/\*\*/g, '');
        extracted = extracted.replace(/^-\s*/, '');
        extracted = extracted.replace(/\s*\([^)]*\)/g, '');
        extracted = extracted.replace(/\s*-\s*[^$]*$/g, '');

        return extracted;
      }
    } catch (error) {
      // console.error('Error extracting section:', error);
    }

    return fallback;
  }

  /**
   * Handle OpenAI API errors
   */
  handleOpenAIError (error) {
    if (error.message === 'OpenAI API timeout') {
      const timeoutError = new Error('Request timeout. The AI analysis is taking too long. Please try with fewer or smaller images.');
      timeoutError.statusCode = 408;
      return timeoutError;
    }

    if (error.code === 'insufficient_quota') {
      const quotaError = new Error('API quota exceeded. Please try again later.');
      quotaError.statusCode = 429;
      return quotaError;
    }

    if (error.code === 'invalid_api_key') {
      const keyError = new Error('Invalid API key. Please check your configuration.');
      keyError.statusCode = 401;
      return keyError;
    }

    if (error.code === 'rate_limit_exceeded') {
      const rateError = new Error('Rate limit exceeded. Please wait a moment before trying again.');
      rateError.statusCode = 429;
      return rateError;
    }

    return error;
  }

  /**
   * Generate unique request ID
   */
  generateRequestId () {
    return Math.random().toString(36).substr(2, 9);
  }

  /**
   * Check if the response contains fallback/mock data
   * @param {Object} sections - Parsed response sections
   * @returns {boolean} True if contains fallback data
   */
  isFallbackData (sections) {
    if (!sections || typeof sections !== 'object') {
      return true;
    }

    // Check for common fallback patterns
    const hasFallbackTitle = sections.title === 'Product Title' || 
      sections.title === 'Product' ||
      sections.title === 'Premium Product' ||
      sections.title === 'Vintage Item' ||
      sections.title === 'Vehicle';

    const hasFallbackDescription = sections.description === 'Product description will be generated here.' ||
      sections.description === 'Auction description will be generated here.' ||
      sections.description === 'Automotive description will be generated here.';

    const hasMockDataPattern = sections.title && (
      sections.title.includes('Brand Premium') ||
      sections.title.includes('Premium Product') ||
      (sections.title.includes('Brand') && sections.title.includes('Premium'))
    );

    return hasFallbackTitle || hasFallbackDescription || hasMockDataPattern;
  }
}

module.exports = OpenAIService;
