/* eslint-disable no-console */
const OpenAI = require('openai');
const config = require('../config');
const Logger = require('../utils/logger');
const CONSTANTS = require('../constants');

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
  async generateListing (images, businessType = CONSTANTS.BUSINESS_TYPES.AUCTION, prompt = null, originalFiles = null, additionalNotes = null, selectedModel = 'auto') {
    try {
      Logger.ai('OpenAI', `Generating listing for ${businessType} with ${images.length} images`);
      Logger.debug('Image details:', images.map(img => ({
        type: img.type,
        hasImageUrl: !!img.image_url,
        urlType: img.image_url?.url?.startsWith('data:') ? 'base64' : 'url',
        urlLength: img.image_url?.url?.length || 0
      })));

      // Use custom prompt or generate default based on business type
      let finalPrompt = prompt || this.generatePrompt(businessType, images.length);

      // Add additional notes to the prompt if provided
      if (additionalNotes && additionalNotes.trim()) {
        finalPrompt += `\n\nADDITIONAL CONTEXT FROM USER:\n${additionalNotes.trim()}`;
        Logger.debug(`Added additional notes to prompt: ${additionalNotes.length} characters`);
      }

      Logger.debug(`Using prompt length: ${finalPrompt.length} characters`);

      // Determine which model to use based on selection
      let targetModel = CONSTANTS.AI_MODELS.GPT_4O_MINI;
      if (selectedModel === 'gpt-5-mini') {
        targetModel = CONSTANTS.AI_MODELS.GPT_5_MINI;
      } else if (selectedModel === 'gpt-4o-mini') {
        targetModel = CONSTANTS.AI_MODELS.GPT_4O_MINI;
      } else if (selectedModel === 'auto') {
        // Auto: GPT-4o-mini first; step up to autoUpgradeModel (default gpt-5-mini) if weak or errors
        targetModel = CONSTANTS.AI_MODELS.GPT_4O_MINI;
      }

      const upgradeModel = config.openai.autoUpgradeModel;

      Logger.debug(`Selected model: ${targetModel} (user choice: ${selectedModel})`);

      // Try the selected model first
      let completion;
      let modelUsed = targetModel;

      try {
        Logger.ai('OpenAI', `Attempting with ${targetModel} first...`);
        completion = await this.generateWithModel(targetModel, finalPrompt, images);

        // Check if the response is generic/mock data
        const response = completion.choices[0].message.content;
        console.log(`[OpenAI] ${targetModel} response: ${response}`);
        const isGenericResponse = this.isGenericResponse(response);

        if (isGenericResponse) {
          // Auto: upgrade from gpt-4o-mini to stronger mini-tier model
          if (selectedModel === 'auto' && targetModel === 'gpt-4o-mini') {
            console.log(`[OpenAI] GPT-4o-mini produced generic response, upgrading to ${upgradeModel}...`);
            try {
              completion = await this.generateWithModel(upgradeModel, finalPrompt, images);
              modelUsed = upgradeModel;

              const upgradeResponse = completion.choices[0].message.content;
              console.log(`[OpenAI] ${upgradeModel} response: ${upgradeResponse}`);
              const isUpgradeGeneric = this.isGenericResponse(upgradeResponse);

              if (isUpgradeGeneric) {
                console.log('[OpenAI] Both models produced poor responses, using fallback content...');
                completion = this.generateFallbackResponse(images, businessType, originalFiles);
                modelUsed = 'fallback';
              }
            } catch (upgradeError) {
              console.log(`[OpenAI] ${upgradeModel} failed or refused, using fallback content...`);
              completion = this.generateFallbackResponse(images, businessType, originalFiles);
              modelUsed = 'fallback';
            }
          } else {
            console.log('[OpenAI] Selected model produced generic response, using fallback content...');
            completion = this.generateFallbackResponse(images, businessType, originalFiles);
            modelUsed = 'fallback';
          }
        } else {
          console.log(`[OpenAI] ${targetModel} produced good response, using it.`);
        }
      } catch (error) {
        // Log detailed error for investigation
        console.error(`[OpenAI] ${targetModel} request failed:`, {
          message: error.message,
          code: error.code,
          type: error.type,
          status: error.status,
          statusCode: error.statusCode,
          responseError: error.response?.data || error.response?.error || null
        });

        // Auto: retry with upgrade model after gpt-4o-mini error
        if (selectedModel === 'auto' && targetModel === 'gpt-4o-mini') {
          console.log(`[OpenAI] GPT-4o-mini failed, falling back to ${upgradeModel}...`);
          try {
            completion = await this.generateWithModel(upgradeModel, finalPrompt, images);
            modelUsed = upgradeModel;
          } catch (upgradeError) {
            console.log(`[OpenAI] ${upgradeModel} also failed, using fallback content...`);
            completion = this.generateFallbackResponse(images, businessType, originalFiles);
            modelUsed = 'fallback';
          }
        } else {
          console.log('[OpenAI] Selected model failed, using fallback content...');
          completion = this.generateFallbackResponse(images, businessType, originalFiles);
          modelUsed = 'fallback';
        }
      }

      const response = completion.choices[0].message.content;
      console.log(`[OpenAI] Final response from ${modelUsed}: ${response.length} characters`);
      console.log(`[OpenAI] Response preview: ${response.substring(0, 200)}...`);
      console.log(`[OpenAI] Full response: ${response}`);

      const sections = this.parseResponse(response, businessType);
      console.log('[OpenAI] Parsed sections:', {
        title: sections.title,
        description: `${sections.description?.substring(0, 100)}...`,
        hasTitle: !!sections.title,
        hasDescription: !!sections.description,
        modelUsed
      });

      return {
        success: true,
        data: sections,
        usage: completion.usage,
        requestId: this.generateRequestId(),
        modelUsed
      };
    } catch (error) {
      console.error('[OpenAI] All models failed:', error.message);
      throw this.handleOpenAIError(error);
    }
  }

  /**
   * Generate completion with specific model
   */
  async generateWithModel (model, prompt, images) {
    return await Promise.race([
      this.client.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content: 'You are a technical data extraction specialist. Your job is to read and transcribe visible text from product packaging images for database entry and ecommerce listing purposes. This is purely a data extraction task - you are not providing any advice, recommendations, or medical information. You are simply reading text that is visible on product packaging.'
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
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
  }

  /**
   * Check if response is generic/mock data
   */
  isGenericResponse (response) {
    const genericPatterns = [
      'Premium Product',
      'Standard Pack',
      'Discover Reliable Performance',
      'Elevate your'
    ];

    const responseLower = response.toLowerCase();
    const hasGenericPatterns = genericPatterns.some(pattern =>
      responseLower.includes(pattern.toLowerCase())
    );

    // Check for refusal responses
    const refusalPatterns = [
      'i can\'t assist',
      'i\'m sorry',
      'i cannot help',
      'i\'m not able to',
      'i can\'t help',
      'i cannot assist',
      'i\'m unable to',
      'i can\'t provide',
      'i cannot provide'
    ];

    const hasRefusalPatterns = refusalPatterns.some(pattern =>
      responseLower.includes(pattern.toLowerCase())
    );

    // Also check if response is too short or generic
    const isTooShort = response.length < 500;
    const hasGenericStructure = response.includes('Brand Product') &&
                               response.includes('Quality Accessories') &&
                               response.includes('Standard Pack');

    console.log('[OpenAI] Generic response check:', {
      hasGenericPatterns,
      hasRefusalPatterns,
      isTooShort,
      hasGenericStructure,
      isGeneric: hasGenericPatterns || hasRefusalPatterns || (isTooShort && hasGenericStructure)
    });

    return hasGenericPatterns || hasRefusalPatterns || (isTooShort && hasGenericStructure);
  }

  /**
   * Generate fallback response when AI models refuse to analyze
   */
  generateFallbackResponse (images, businessType, originalFiles = null) {
    console.log(`[OpenAI] Generating fallback response for ${businessType}`);

    // Try to extract product info from original filename first
    let productName = 'Product';

    if (originalFiles && originalFiles.length > 0) {
      const originalFilename = originalFiles[0].originalname || '';
      console.log(`[OpenAI] Using original filename: ${originalFilename}`);
      productName = this.cleanFilename(originalFilename);
    } else {
      // Fallback to extracting from image URL
      const imageUrl = images[0]?.image_url?.url || '';
      const filename = this.extractFilenameFromUrl(imageUrl) || 'product';
      productName = this.cleanFilename(filename);
    }

    console.log(`[OpenAI] Extracted product name: ${productName}`);

    // Create more specific fallback content based on product name
    let specificDescription = '';
    let specificPricing = { regular: '$29.99', sale: '$24.99', wholesale: '$19.99' };

    if (productName.toLowerCase().includes('arthrotec')) {
      specificDescription = `<h6>${productName}</h6>
<p>This medication contains Diclofenac and Misoprostol, commonly used for arthritis pain relief. Please verify the exact dosage and quantity from the packaging.</p>
<h6>What it does / Who it's for</h6>
<p>This medication is typically prescribed for arthritis and pain management. Please review the packaging for specific indications and usage instructions.</p>
<h6>Why choose this product?</h6>
<ul>
<li><strong>Prescription Medication</strong>: Requires valid prescription from healthcare provider</li>
<li><strong>Quality Assured</strong>: Manufactured under strict pharmaceutical standards</li>
<li><strong>Proven Formula</strong>: Contains established active ingredients</li>
</ul>
<h6>What's inside</h6>
<ul>
<li>Please check packaging for exact tablet count and dosage</li>
<li>Verify expiration date and batch number</li>
<li>Review all package inserts and instructions</li>
</ul>`;
      specificPricing = { regular: '$45.99', sale: '$39.99', wholesale: '$32.99' };
    } else {
      specificDescription = `<h6>${productName}</h6>
<p>This product requires manual review for accurate listing details.</p>
<h6>What it does / Who it's for</h6>
<p>Please review the product image to provide accurate details about this item.</p>
<h6>Why choose this product?</h6>
<ul>
<li><strong>Quality</strong>: Please verify product quality and specifications</li>
<li><strong>Value</strong>: Competitive pricing based on market research</li>
<li><strong>Reliability</strong>: Trusted product from established sources</li>
</ul>
<h6>What's inside</h6>
<ul>
<li>Product details need manual verification</li>
<li>Please check packaging for complete contents</li>
</ul>`;
    }

    const fallbackResponse = {
      choices: [{
        message: {
          content: `🔹 **Title:** ${productName}
🔹 **Regular Price:** ${specificPricing.regular}
🔹 **Sale Price:** ${specificPricing.sale}
🔹 **Wholesale Price:** ${specificPricing.wholesale}
🔹 **Historic Sales Data:** Market research data will be included here.
🔹 **Product Description:** ${specificDescription}
🔹 **Product Tags:** product, item, manual-review, ${productName.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, '-')}`
        }
      }],
      usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 }
    };

    return fallbackResponse;
  }

  /**
   * Extract filename from URL
   */
  extractFilenameFromUrl (url) {
    try {
      if (url.startsWith('data:')) {
        // For base64 data URLs, we can't extract filename easily
        return 'product-image';
      }
      const urlObj = new URL(url);
      const pathname = urlObj.pathname;
      return pathname.split('/').pop() || 'product-image';
    } catch (error) {
      return 'product-image';
    }
  }

  /**
   * Clean filename to create product name
   */
  cleanFilename (filename) {
    let cleaned = filename
      .replace(/\.(webp|jpg|jpeg|png|gif)$/i, '') // Remove extensions
      .replace(/[_-]/g, ' ') // Replace underscores and dashes with spaces
      .replace(/\b\d{8}-\d{4}-\d{4}-\d{4}-\d{12}\b/g, '') // Remove UUIDs
      .replace(/\b[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\b/gi, '') // Remove UUIDs (case insensitive)
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim();

    // Special handling for ARTHROTEC filename
    if (cleaned.toLowerCase().includes('arthrotec')) {
      // Extract the meaningful parts: ARTHROTEC 75mg 20 Tablets Diclofenac Misoprostol
      const parts = cleaned.split(' ');
      const meaningfulParts = parts.filter(part =>
        part.toLowerCase().includes('arthrotec') ||
        part.includes('mg') ||
        part.includes('tablets') ||
        part.toLowerCase().includes('diclofenac') ||
        part.toLowerCase().includes('misoprostol') ||
        /^\d+$/.test(part) // Keep numbers
      );
      cleaned = meaningfulParts.join(' ');
    }

    // Final cleanup
    cleaned = cleaned
      .replace(/^[^a-zA-Z]*/, '') // Remove leading non-letters
      .replace(/[^a-zA-Z0-9\s-]/g, '') // Keep only letters, numbers, spaces, and dashes
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim();

    // If we end up with nothing meaningful, use a default
    if (!cleaned || cleaned.length < 3) {
      cleaned = 'Product';
    }

    return cleaned;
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
    case CONSTANTS.BUSINESS_TYPES.ECOMMERCE:
      return this.generateEcommercePrompt(imageText);
    case CONSTANTS.BUSINESS_TYPES.AUTOS:
      return this.generateAutosPrompt(imageText);
    default:
      return this.generateAuctionPrompt(imageText);
    }
  }

  /**
   * Generate ecommerce prompt
   */
  generateEcommercePrompt (imageText) {
    return `You are an expert ecommerce product listing specialist. Analyze the product image and create a professional ecommerce listing.

TASK: Create a comprehensive ecommerce product listing based on the image analysis.

Generate an ecommerce listing based on your analysis of ${imageText}. Use this exact JSON format:

\`\`\`json
{
  "name": "[SEO-optimized product title, max 60 chars]",
  "regular_price": "[Standard retail price based on market research, e.g., $29.99]",
  "sale_price": "[Discounted price for promotion, e.g., $24.99]",
  "wholesale_price": "[Bulk purchase pricing, e.g., $19.99]",
  "historic_sales_data": "[Ecommerce market analysis including: Amazon, eBay, Shopify stores, wholesale platforms, competitor pricing, seasonal trends, conversion rates, customer reviews, market demand. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: 'Amazon (Dec 2024): $25-35, eBay (Nov 2024): $20-30, Shopify stores (Oct 2024): $28-40, Wholesale platforms (Sep 2024): $15-25']",
  "description_markdown": "[Write a detailed ecommerce description in HTML format with these sections. Use H6 for all headings. Use proper HTML list tags. NO markdown formatting - use HTML only.]",
  "tags": ["15-20 relevant ecommerce tags", "focusing on product category", "benefits", "target audience", "SEO keywords"],
  "meta_title": "[SEO-optimized meta title]",
  "meta_description": "[SEO-optimized meta description]",
  "slug": "[URL-friendly slug]",
  "image_alt": ["Product image description 1", "Product image description 2"]
}
\`\`\`

IMPORTANT: The description_markdown should include these HTML sections:

<h6>[Product Title]</h6>
[Brief 1-2 sentence hook about the product and its benefits]

<h6>What it does / Who it's for</h6>
[2-3 sentences introducing the product and target audience]

<h6>Why choose this product?</h6>
<ul>
<li><strong>Feature 1</strong>: Description of benefit</li>
<li><strong>Feature 2</strong>: Description of benefit</li>
<li><strong>Feature 3</strong>: Description of benefit</li>
<li><strong>Feature 4</strong>: Description of benefit</li>
<li><strong>Feature 5</strong>: Description of benefit</li>
</ul>

<h6>What's inside</h6>
<ul>
<li>Item 1 with details</li>
<li>Item 2 with details</li>
<li>Item 3 with details</li>
</ul>

<h6>How to use</h6>
<ol>
<li>Step 1: Clear instruction</li>
<li>Step 2: Clear instruction</li>
<li>Step 3: Clear instruction</li>
</ol>

<h6>Who should not use / Precautions</h6>
<ul>
<li>Safety warning 1</li>
<li>Safety warning 2</li>
<li>Safety warning 3</li>
</ul>

<h6>What you get</h6>
<ul>
<li>Format: [Product format]</li>
<li>Pack Size: [Count or quantity]</li>
<li>Additional items included</li>
</ul>

<h6>Frequently Asked Questions</h6>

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

IMPORTANT: Write the description in HTML format only. Use H6 for all headings, proper <ul><li> and <ol><li> tags for lists, and <br> tags for line breaks. Do NOT use markdown formatting like ## or **.`;
  }

  /**
   * Generate autos prompt
   */
  generateAutosPrompt (imageText) {
    return `You are an expert automotive specialist and appraiser. Your job is to analyze vehicle images and create accurate automotive listings for online marketplaces.

TASK: Analyze ${imageText} and create an automotive listing based ONLY on the visible vehicle information.

IMPORTANT DISCLAIMERS:
- This is for AUTOMOTIVE LISTING purposes only
- You are NOT providing medical, health, or any other advice
- You are NOT recommending or endorsing any vehicles
- You are simply describing what you see in the vehicle image
- This is for creating accurate automotive listings on online platforms

ANALYZE THE IMAGE FOR:
- Vehicle make, model, and year (visible text)
- Vehicle condition and features visible
- Mileage, trim level, or specifications (if visible)
- Any damage, modifications, or special features
- Interior and exterior details
- Target market based on visible vehicle information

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
    return `You are an expert auction specialist and appraiser. Your job is to analyze item images and create accurate auction listings for online auction platforms.

TASK: Analyze ${imageText} and create an auction listing based ONLY on the visible item information.

IMPORTANT DISCLAIMERS:
- This is for AUCTION LISTING purposes only
- You are NOT providing medical, health, or any other advice
- You are NOT recommending or endorsing any items
- You are simply describing what you see in the item image
- This is for creating accurate auction listings on online platforms

ANALYZE THE IMAGE FOR:
- Item name and brand (visible text)
- Item type, age, and condition
- Any markings, signatures, or identifying features
- Materials, dimensions, or specifications visible
- Rarity factors and historical significance
- Target audience based on visible item information

Generate an auction listing based on your analysis of ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized title, max 60 chars. Be creative and varied: avoid overusing "Uncommon" or "Rare". Use appetizing alternatives like "Distinctive", "Standout", "Collector-grade", "Notable", "Exceptional", "Sought-after", or specific descriptors that fit the item.]
🔹 **Starting Bid:** [Competitive starting price based on market research, e.g., $15.00]
🔹 **Reserve Price:** [Fair reserve price based on market data, e.g., $25.00] 
🔹 **Buy Now Price:** [Attractive buy-now price based on market analysis, e.g., $45.00]
🔹 **Historic Sales Data:** [Comprehensive market research including: eBay completed listings (last 6 months), Heritage Auctions, LiveAuctioneers, Sotheby's, international auction houses, similar condition/age/rarity items, seasonal trends, market fluctuations. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "eBay (Dec 2024): $28-45, Heritage Auctions (Nov 2024): $35-60, LiveAuctioneers (Oct 2024): $22-38, Sotheby's (Sep 2024): $40-55"]
🔹 **Product Description:** [Write a detailed description in HTML format. Do NOT use a heading called "Hook". Start with a strong opening paragraph (2-3 compelling sentences that draw the buyer in), then use these sections. Use <strong> tags for headings and <ul><li> tags for bullet points. NO markdown. Do NOT include Auction Terms, bidding rules, reserve price, or payment terms in the description.]

[Opening paragraph: 2-3 compelling sentences introducing the item—no heading above it]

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

    if (businessType === CONSTANTS.BUSINESS_TYPES.ECOMMERCE) {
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
    } else if (businessType === CONSTANTS.BUSINESS_TYPES.AUTOS) {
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
