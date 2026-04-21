/* eslint-disable no-console */
const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');
const Logger = require('../utils/logger');
const CONSTANTS = require('../constants');

class ClaudeService {
  constructor () {
    this.client = new Anthropic({
      apiKey: config.claude.apiKey
    });
  }

  /**
   * Generate product listing using Claude
   * @param {Array} images - Array of image data (base64)
   * @param {string} businessType - Type of business (auction, ecommerce, autos)
   * @param {string} prompt - Custom prompt (optional)
   * @returns {Promise<Object>} Generated listing data
   */
  async generateListing (images, businessType = CONSTANTS.BUSINESS_TYPES.ECOMMERCE, prompt = null, additionalNotes = null, selectedModel = 'auto') {
    try {
      Logger.ai('Claude', `Generating listing for ${businessType} with ${images.length} images`);

      // Use custom prompt or generate default based on business type
      let finalPrompt = prompt || this.generatePrompt(businessType, images.length);

      // Add additional notes to the prompt if provided
      if (additionalNotes && additionalNotes.trim()) {
        finalPrompt += `\n\nADDITIONAL CONTEXT FROM USER:\n${additionalNotes.trim()}`;
        Logger.debug(`Added additional notes to prompt: ${additionalNotes.length} characters`);
      }

      Logger.debug(`Using prompt length: ${finalPrompt.length} characters`);
      Logger.debug(`Custom prompt provided: ${!!prompt}`);
      Logger.debug(`Prompt preview: ${finalPrompt.substring(0, 100)}...`);

      const primaryModel = config.claude.model;
      const upgradeModel = config.claude.autoUpgradeModel;

      Logger.debug(`Claude primary: ${primaryModel}, upgrade: ${upgradeModel} (user choice: ${selectedModel})`);

      const claudeImages = await this.convertImagesToClaudeFormat(images);
      Logger.debug(`Converted ${claudeImages.length} images to Claude format`);

      const runModel = async (model) => this.generateWithClaudeModel(model, finalPrompt, claudeImages);

      let completion;
      let modelUsed;

      if (selectedModel === 'claude-3-5-haiku') {
        modelUsed = primaryModel;
        Logger.ai('Claude', `Using ${primaryModel} (explicit Haiku)`);
        completion = await runModel(primaryModel);
        const text = completion.content[0].text;
        if (this.isGenericResponse(text)) {
          throw new Error('Claude returned insufficient listing content');
        }
      } else if (selectedModel === 'claude-3-5-sonnet') {
        modelUsed = upgradeModel;
        Logger.ai('Claude', `Using ${upgradeModel} (explicit Sonnet)`);
        completion = await runModel(upgradeModel);
        const textSonnet = completion.content[0].text;
        if (this.isGenericResponse(textSonnet)) {
          throw new Error('Claude returned insufficient listing content');
        }
      } else {
        // auto: Haiku first → Sonnet if Haiku errors or returns a weak/generic reply
        modelUsed = primaryModel;
        try {
          Logger.ai('Claude', `Attempting with ${primaryModel}...`);
          completion = await runModel(primaryModel);
        } catch (err) {
          console.error(`[Claude] ${primaryModel} request failed:`, err.message);
          console.log(`[Claude] Falling back to ${upgradeModel}...`);
          completion = await runModel(upgradeModel);
          modelUsed = upgradeModel;
        }

        let text = completion.content[0].text;
        console.log(`[Claude] ${modelUsed} response length: ${text.length}`);

        if (this.isGenericResponse(text) && modelUsed === primaryModel) {
          console.log(`[Claude] ${primaryModel} produced generic response, upgrading to ${upgradeModel}...`);
          completion = await runModel(upgradeModel);
          modelUsed = upgradeModel;
          text = completion.content[0].text;
          console.log(`[Claude] ${upgradeModel} response length: ${text.length}`);
        }

        if (this.isGenericResponse(text)) {
          throw new Error('Claude Haiku and Sonnet both returned insufficient listing content');
        }
      }

      const response = completion.content[0].text;
      Logger.debug(`Response length: ${response.length} characters`);
      Logger.debug(`Response preview: ${response.substring(0, 200)}...`);

      const sections = this.parseResponse(response, businessType);
      Logger.debug('Parsed sections:', {
        title: sections.title,
        description: `${sections.description?.substring(0, 100)}...`,
        hasTitle: !!sections.title,
        hasDescription: !!sections.description
      });

      return {
        success: true,
        data: sections,
        usage: completion.usage,
        requestId: this.generateRequestId(),
        modelUsed
      };
    } catch (error) {
      console.error('[Claude] Error:', error.message);
      throw this.handleClaudeError(error);
    }
  }

  /**
   * @param {string} model - Anthropic model id
   */
  async generateWithClaudeModel (model, finalPrompt, claudeImages) {
    return await this.client.messages.create({
      model,
      max_tokens: config.claude.maxTokens,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: finalPrompt },
            ...claudeImages
          ]
        }
      ]
    });
  }

  /**
   * Same heuristics as OpenAI path for weak/refusal listings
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

    const isTooShort = response.length < 500;
    const hasGenericStructure = response.includes('Brand Product') &&
      response.includes('Quality Accessories') &&
      response.includes('Standard Pack');

    return hasGenericPatterns || hasRefusalPatterns || (isTooShort && hasGenericStructure);
  }

  /**
   * Convert images to Claude format (base64)
   */
  async convertImagesToClaudeFormat (images) {
    const convertedImages = [];

    for (const image of images) {
      if (image.image_url && image.image_url.url) {
        const url = image.image_url.url;

        // If it's already base64, extract the data
        if (url.startsWith('data:')) {
          const [header, data] = url.split(',');
          const mediaType = header.match(/data:([^;]+)/)[1];

          convertedImages.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data
            }
          });
        } else {
          // If it's a blob URL, we need to convert it to base64
          console.log(`[Claude] Converting blob URL to base64: ${url}`);
          try {
            const { base64Data, mediaType } = await this.convertBlobUrlToBase64(url);
            convertedImages.push({
              type: 'image',
              source: {
                type: 'base64',
                media_type: mediaType,
                data: base64Data
              }
            });
          } catch (error) {
            console.error('[Claude] Failed to convert blob URL to base64:', error.message);
            // Skip this image if conversion fails
            continue;
          }
        }
      }
    }

    return convertedImages;
  }

  /**
   * Convert blob URL to base64
   * @returns {Promise<{base64Data: string, mediaType: string}>}
   */
  async convertBlobUrlToBase64 (blobUrl) {
    try {
      // Fetch the blob URL
      const response = await fetch(blobUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch blob: ${response.status}`);
      }

      // Get the Content-Type from response headers
      let mediaType = response.headers.get('content-type');

      // If Content-Type is not available, try to detect from URL extension
      if (!mediaType || !mediaType.startsWith('image/')) {
        const urlLower = blobUrl.toLowerCase();
        if (urlLower.includes('.png')) {
          mediaType = 'image/png';
        } else if (urlLower.includes('.gif')) {
          mediaType = 'image/gif';
        } else if (urlLower.includes('.webp')) {
          mediaType = 'image/webp';
        } else if (urlLower.includes('.jpg') || urlLower.includes('.jpeg')) {
          mediaType = 'image/jpeg';
        } else {
          // Default to jpeg if we can't determine
          mediaType = 'image/jpeg';
        }
        console.log(`[Claude] Detected media type from URL: ${mediaType}`);
      } else {
        console.log(`[Claude] Using Content-Type from headers: ${mediaType}`);
      }

      // Get the buffer
      const buffer = await response.arrayBuffer();

      // Convert to base64
      const base64 = Buffer.from(buffer).toString('base64');

      console.log(`[Claude] Successfully converted blob URL to base64 (${base64.length} chars)`);
      return { base64Data: base64, mediaType };
    } catch (error) {
      console.error('[Claude] Error converting blob URL to base64:', error.message);
      throw error;
    }
  }

  /**
   * Generate prompt based on business type
   */
  generatePrompt (businessType, imageCount) {
    const imageText = imageCount === 1 ? 'this image' : `these ${imageCount} images`;

    switch (businessType) {
    case CONSTANTS.BUSINESS_TYPES.ECOMMERCE:
      return this.generateEcommercePrompt(imageText);
    case CONSTANTS.BUSINESS_TYPES.AUTOS:
      return this.generateAutosPrompt(imageText);
    case 'health':
      return this.generateHealthPrompt(imageText);
    default:
      return this.generateAuctionPrompt(imageText);
    }
  }

  /**
   * Generate ecommerce prompt for Claude
   */
  generateEcommercePrompt (imageText) {
    return `You are an expert ecommerce listing specialist. Analyze ${imageText} and create a professional product listing.

TASK: Create a comprehensive ecommerce product listing based on the image analysis.

REQUIRED FORMAT:

🔹 **Title:** [SEO-optimized product title, max 60 chars]
🔹 **Regular Price:** [Standard retail price based on market research, e.g., $29.99]
🔹 **Sale Price:** [Discounted price for promotion, e.g., $24.99] 
🔹 **Wholesale Price:** [Bulk purchase pricing, e.g., $19.99]
🔹 **Historic Sales Data:** [Ecommerce market analysis including: Amazon, eBay, Shopify stores, wholesale platforms, competitor pricing, seasonal trends, conversion rates, customer reviews, market demand. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "Amazon (Dec 2024): $25-35, eBay (Nov 2024): $20-30, Shopify stores (Oct 2024): $28-40, Wholesale platforms (Sep 2024): $15-25"]
🔹 **Product Description:** [Write a detailed ecommerce description in HTML format with these sections. Use H6 for all headings. Use proper HTML list tags. NO markdown formatting - use HTML only.]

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
<li>Item 1</li>
<li>Item 2</li>
<li>Item 3</li>
</ul>

🔹 **Product Tags:** [Comma-separated tags for SEO and filtering]`;
  }

  /**
   * Generate auction prompt for Claude
   */
  generateAuctionPrompt (imageText) {
    return `You are an expert auction listing specialist. Analyze ${imageText} and create a professional auction listing.

IMPORTANT: You MUST follow this exact format. Do not deviate from the structure below.

TASK: Create a comprehensive auction listing based on the image analysis.

REQUIRED FORMAT - COPY THIS EXACTLY:

🔹 **Title:** [SEO-optimized title, max 60 chars. Be creative and varied: avoid overusing "Uncommon" or "Rare". Use appetizing alternatives like "Distinctive", "Standout", "Collector-grade", "Notable", "Exceptional", "Sought-after", or specific descriptors that fit the item.]
🔹 **Starting Bid:** [Your competitive starting price here, e.g., $15.00]
🔹 **Reserve Price:** [Your fair reserve price here, e.g., $25.00] 
🔹 **Buy Now Price:** [Your attractive buy-now price here, e.g., $45.00]
🔹 **Historic Sales Data:** [Your comprehensive market research here including: eBay completed listings (last 6 months), Heritage Auctions, LiveAuctioneers, Sotheby's, international auction houses, similar condition/age/rarity items, seasonal trends, market fluctuations. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "eBay (Dec 2024): $28-45, Heritage Auctions (Nov 2024): $35-60, LiveAuctioneers (Oct 2024): $22-38, Sotheby's (Sep 2024): $40-55"]
🔹 **Product Description:** [Your detailed description in HTML format. Do NOT use a heading called "Hook". Start with a strong opening paragraph (2-3 compelling sentences that draw the buyer in), then use these sections. Use <strong> tags for headings and <ul><li> tags for bullet points. NO markdown. Do NOT include Auction Terms, bidding rules, reserve price, or payment terms in the description.]

[Opening paragraph: 2-3 compelling sentences introducing the item—no heading above it]

<strong>Product Details</strong>
[Your description of what the product is, its features, materials, dimensions]

<strong>Historical Significance</strong>
[Your explanation of the historical or cultural importance]

<strong>Condition & Authenticity</strong>
[Your description of the condition, any wear, authenticity markers]

<strong>Provenance</strong>
[Any known history or previous ownership]

🔹 **Product Tags:** [Your comma-separated tags for SEO and filtering]

Remember: Use the exact format above with the 🔹 symbols and **bold** formatting.`;
  }

  /**
   * Generate autos prompt for Claude
   */
  generateAutosPrompt (imageText) {
    return `You are an OCR specialist. Read all visible text from ${imageText} and create an automotive listing.

OCR TASK: Read all visible text from ${imageText} and transcribe it exactly as it appears.

After transcribing all visible text, format it as an automotive listing using this exact format:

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

<strong>Condition & History</strong>
[Describe the vehicle's condition, any accidents, service history]

<strong>Why This Vehicle?</strong>
[Highlight unique selling points and value proposition]

🔹 **Product Tags:** [Comma-separated tags for SEO and filtering]`;
  }

  /**
   * Generate health prompt for Claude
   */
  generateHealthPrompt (imageText) {
    return `You are a pharmaceutical and medical product specialist. Your task is to analyze medication and health product images for accurate ecommerce listings.

HEALTH PRODUCT ANALYSIS: Analyze ${imageText} and extract all visible information from the medication packaging.

REQUIRED INFORMATION EXTRACTION:
- Product name and brand (exact text from packaging)
- Active ingredients (chemical names visible)
- Dosage strength (mg, ml, etc.)
- Quantity and package size (tablets, capsules, etc.)
- Manufacturer information
- Regulatory text and warnings
- Expiration date if visible
- Batch/lot numbers if visible
- Any special instructions or storage requirements

IMPORTANT: This is for creating accurate pharmaceutical product listings for ecommerce platforms. You are not providing medical advice, only describing what you see on the packaging.

After extracting all information, format it as a health product listing using this exact format:

🔹 **Title:** [Write ONLY the product title - no prefix like "Product name:". Include all key information visible on the packaging: brand name, product variant (e.g. Night), active ingredients (e.g. Paracetamol + Diphenhydramine), quantity and form (e.g. 20 Tablets). Example: "Panadol Night Paracetamol + Diphenhydramine 20 Tablets". Max 80 characters.]
🔹 **Regular Price:** [Standard retail price based on pharmaceutical market research, e.g., $45.99]
🔹 **Sale Price:** [Discounted price for promotion, e.g., $39.99] 
🔹 **Wholesale Price:** [Bulk purchase pricing, e.g., $32.99]
🔹 **Historic Sales Data:** [Pharmaceutical market analysis including: pharmacy chains, online pharmacies, wholesale distributors, insurance formularies, generic vs brand pricing, seasonal trends, regulatory changes. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Example: "CVS Pharmacy (Dec 2024): $42-48, Walgreens (Nov 2024): $40-46, Online Pharmacies (Oct 2024): $38-44, Wholesale (Sep 2024): $30-36"]
🔹 **Product Description:** [Write a detailed pharmaceutical product description in HTML format with these sections. Use H6 for all headings. Use proper HTML list tags. NO markdown formatting - use HTML only.]

<h6>[Product Name]</h6>
[Brief description of the medication and its primary use]

<h6>Active Ingredients</h6>
[List the active ingredients and their dosages as shown on packaging]

<h6>Indications</h6>
[What this medication is used for, based on packaging information]

<h6>Dosage & Administration</h6>
[How to take this medication, based on packaging instructions]

<h6>Important Information</h6>
<ul>
<li><strong>Prescription Required</strong>: This medication requires a valid prescription</li>
<li><strong>Storage</strong>: Store as directed on packaging</li>
<li><strong>Expiration</strong>: Check expiration date before use</li>
<li><strong>Consult Healthcare Provider</strong>: Always consult with your doctor or pharmacist</li>
</ul>

<h6>Safety Information</h6>
[Any warnings, contraindications, or safety information visible on packaging]

🔹 **Product Tags:** [Comma-separated tags for SEO and filtering]`;
  }

  /**
   * Parse Claude's structured response format
   */
  parseResponse (response, businessType) {
    console.log(`[Claude] Parsing response for ${businessType}`);
    console.log(`[Claude] Response preview: ${response.substring(0, 200)}...`);

    const sections = {
      title: 'Product Title',
      description: '', // Start with empty description
      regularPrice: '$0.00',
      salePrice: '$0.00',
      wholesalePrice: '$0.00',
      historicSalesData: 'Market data will be included here.',
      tags: 'product, listing'
    };

    try {
      // Parse title - try multiple formats
      let titleMatch = response.match(/🔹\s*\*\*Title:\*\*\s*(.+?)(?=\n|$)/);
      if (!titleMatch) {
        titleMatch = response.match(/Title:\s*(.+?)(?=\n|$)/);
      }
      if (!titleMatch) {
        titleMatch = response.match(/\*\*Title:\*\*\s*(.+?)(?=\n|$)/);
      }
      if (!titleMatch) {
        titleMatch = response.match(/Title:\s*(.+?)(?=\n|$)/);
      }
      // For health products, try to extract from plain text format
      if (!titleMatch && businessType === 'health') {
        // Look for product name in the response
        const lines = response.split('\n');

        // Try to find a line that looks like a product name (not a description intro)
        for (const line of lines) {
          const trimmedLine = line.trim();
          if (trimmedLine &&
              !trimmedLine.includes('Here\'s a product listing') &&
              !trimmedLine.includes('Product Highlights') &&
              !trimmedLine.includes('I apologize') &&
              !trimmedLine.includes('Key Features') &&
              !trimmedLine.includes('Benefits') &&
              trimmedLine.length < 100 && // Reasonable product name length
              trimmedLine.includes(' ')) { // Has multiple words
            titleMatch = [null, trimmedLine];
            break;
          }
        }
      }

      console.log('[Claude] Title regex match:', titleMatch);
      if (titleMatch && titleMatch[1]) {
        sections.title = titleMatch[1].trim();
        console.log('[Claude] Extracted title:', sections.title);
      }

      // Clean up title for health products - remove common prefixes
      if (businessType === 'health') {
        if (sections.title.startsWith('Product Listing:')) {
          sections.title = sections.title.replace('Product Listing:', '').trim();
        }
        if (sections.title.startsWith('Product name:') || sections.title.startsWith('Product Name:')) {
          sections.title = sections.title.replace(/^Product\s+[Nn]ame:\s*/i, '').trim();
        }
        if (sections.title.includes('Here\'s a product listing description for')) {
          sections.title = sections.title.replace(/Here's a product listing description for\s*/, '').replace(':', '').trim();
        }
        console.log('[Claude] Cleaned title:', sections.title);
      }

      // Parse regular price
      const regularPriceMatch = response.match(/🔹\s*\*\*Regular Price:\*\*\s*(.+?)(?=\n|$)/);
      if (regularPriceMatch && regularPriceMatch[1]) {
        sections.regularPrice = regularPriceMatch[1].trim();
      }

      // Parse sale price
      const salePriceMatch = response.match(/🔹\s*\*\*Sale Price:\*\*\s*(.+?)(?=\n|$)/);
      if (salePriceMatch && salePriceMatch[1]) {
        sections.salePrice = salePriceMatch[1].trim();
      }

      // Parse wholesale price
      const wholesalePriceMatch = response.match(/🔹\s*\*\*Wholesale Price:\*\*\s*(.+?)(?=\n|$)/);
      if (wholesalePriceMatch && wholesalePriceMatch[1]) {
        sections.wholesalePrice = wholesalePriceMatch[1].trim();
      }

      // Parse historic sales data
      const historicSalesMatch = response.match(/🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]+?)(?=🔹|$)/);
      if (historicSalesMatch && historicSalesMatch[1]) {
        sections.historicSalesData = historicSalesMatch[1].trim();
      }

      // Parse product description
      const descriptionMatch = response.match(/🔹\s*\*\*Product Description:\*\*\s*([\s\S]+?)(?=🔹|$)/);
      if (descriptionMatch && descriptionMatch[1]) {
        sections.description = descriptionMatch[1].trim();
      } else if (businessType === 'health' && !sections.description) {
        // For health products, try to extract from plain text format
        // Look for description content in the response
        const lines = response.split('\n');
        const descriptionLines = [];
        let collectingDescription = false;

        console.log('[Claude] Health description parsing - lines:', lines.length);

        for (const line of lines) {
          const trimmedLine = line.trim();
          console.log('[Claude] Processing line:', trimmedLine);

          // Start collecting after "Product Description:" or "Product Details:" or "Benefits:" or "Key Features:"
          if (trimmedLine.includes('Product Description:') ||
                  trimmedLine.includes('Product Details:') ||
                  trimmedLine.includes('Benefits:') ||
                  trimmedLine.includes('Key Features:')) {
            collectingDescription = true;
            console.log('[Claude] Found description section, starting collection');
            continue;
          }

          // Stop collecting at certain sections (only if they're standalone section headers, not bullet points)
          // Check if line is a section header (not starting with - or • or other list markers)
          const isSectionHeader = !trimmedLine.match(/^[-•*]\s?/) &&
                                  trimmedLine.endsWith(':');

          if (isSectionHeader && (
            trimmedLine.includes('Recommended Usage:') ||
                  trimmedLine.includes('Size:') ||
                  trimmedLine.includes('Price:') ||
                  trimmedLine.includes('Note:') ||
                  trimmedLine.includes('Product Tags:') ||
                  trimmedLine.includes('Tags:'))) {
            break;
          }

          // Collect description content
          if (collectingDescription && trimmedLine &&
                  !trimmedLine.includes('Product Highlights') &&
                  !trimmedLine.includes('Key Features') &&
                  !trimmedLine.includes('Benefits')) {
            descriptionLines.push(trimmedLine);
            console.log('[Claude] Added to description:', trimmedLine);
          }
        }

        if (descriptionLines.length > 0) {
          sections.description = descriptionLines.join('\n');
          console.log('[Claude] Final description:', sections.description);
        } else {
          console.log('[Claude] No description lines found');
        }
      }

      // Parse tags
      const tagsMatch = response.match(/🔹\s*\*\*Product Tags:\*\*\s*(.+?)(?=\n|$)/);
      if (tagsMatch && tagsMatch[1]) {
        sections.tags = tagsMatch[1].trim();
      } else if (businessType === 'health' && (!sections.tags || sections.tags === 'product, listing')) {
        // For health products, generate relevant tags if none found
        sections.tags = this.generateHealthTags(sections.title, sections.description);
        console.log('[Claude] Generated health tags:', sections.tags);
      }

      // Set fallback description if none found
      if (!sections.description || sections.description.trim() === '') {
        sections.description = 'Product description will be generated here.';
      }

      // For health/pharmaceutical products, add specific fields
      if (businessType === 'health') {
        sections.category = 'pharmaceutical';
        sections.brand = this.extractBrandFromTitle(sections.title);
      }

      console.log('[Claude] Successfully parsed response:', {
        title: sections.title,
        hasDescription: !!sections.description,
        regularPrice: sections.regularPrice,
        salePrice: sections.salePrice
      });

      return sections;
    } catch (error) {
      console.error('[Claude] Error parsing response:', error.message);
      return sections; // Return fallback data
    }
  }

  /**
   * Extract brand name from product title
   */
  extractBrandFromTitle (title) {
    if (!title || title === 'Product Title') return 'Brand';

    // Common pharmaceutical brand patterns
    const brandPatterns = [
      /^([A-Z][a-z]+)\s/, // First word starting with capital
      /^([A-Z]+)\s/, // All caps word
      /^([A-Z][a-z]+[A-Z][a-z]+)\s/ // CamelCase word
    ];

    for (const pattern of brandPatterns) {
      const match = title.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }

    return 'Brand';
  }

  /**
   * Handle Claude errors
   */
  handleClaudeError (error) {
    if (error.status === 401) {
      return new Error('Invalid Claude API key');
    } else if (error.status === 429) {
      return new Error('Claude API rate limit exceeded');
    } else if (error.status === 500) {
      return new Error('Claude API server error');
    } else {
      return new Error(`Claude API error: ${error.message}`);
    }
  }

  /**
   * Generate request ID
   */
  generateRequestId () {
    return Math.random().toString(36).substring(2, 15);
  }

  /**
   * Generate health-specific tags based on product info
   */
  generateHealthTags (title, description) {
    const tags = [];

    // Extract key terms from title
    const titleLower = title.toLowerCase();
    if (titleLower.includes('cough')) tags.push('cough relief', 'cough syrup');
    if (titleLower.includes('linctus')) tags.push('linctus', 'syrup');
    if (titleLower.includes('natural')) tags.push('natural remedy', 'herbal');
    if (titleLower.includes('honey')) tags.push('honey', 'natural ingredients');
    if (titleLower.includes('lemon')) tags.push('lemon', 'citrus');
    if (titleLower.includes('lime')) tags.push('lime', 'citrus');

    // Extract from description
    if (description) {
      const descLower = description.toLowerCase();
      if (descLower.includes('non-drowsy')) tags.push('non-drowsy');
      if (descLower.includes('soothing')) tags.push('soothing');
      if (descLower.includes('relief')) tags.push('relief');
      if (descLower.includes('throat')) tags.push('throat care');
      if (descLower.includes('respiratory')) tags.push('respiratory health');
      if (descLower.includes('children')) tags.push('child-friendly');
      if (descLower.includes('adults')) tags.push('adult use');
    }

    // Add general health tags
    tags.push('health', 'pharmaceutical', 'medicine', 'wellness', 'healthcare');

    // Remove duplicates and return as comma-separated string
    const uniqueTags = [...new Set(tags)];
    return uniqueTags.join(', ');
  }
}

module.exports = ClaudeService;
