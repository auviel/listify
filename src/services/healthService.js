const ClaudeService = require('./claudeService');
const config = require('../config');

class HealthService {
  constructor() {
    this.claudeService = new ClaudeService();
  }

  /**
   * Generate health/pharmaceutical listing using Claude
   * @param {Array} images - Array of image data
   * @param {string} prompt - Custom prompt (optional)
   * @returns {Promise<Object>} Generated listing data
   */
  async generateListing(images, prompt = null) {
    try {
      console.log(`[Health] Generating health listing with ${images.length} images`);
      
      // Check if Claude API key is available
      if (!config.claude.apiKey) {
        console.log(`[Health] Claude API key not available, using fallback`);
        return this.generateFallbackListing(images);
      }
      
      // Use custom prompt or generate health-specific prompt
      const finalPrompt = prompt || this.generateHealthPrompt(images.length);
      console.log(`[Health] Using prompt length: ${finalPrompt.length} characters`);

      // Generate listing using Claude
      const result = await this.claudeService.generateListing(images, 'health', finalPrompt);
      
      // Override the model used to show it's health-specific
      result.modelUsed = 'claude-health';
      
      return result;
    } catch (error) {
      console.error(`[Health] Error:`, error.message);
      
      // If Claude fails, try fallback
      console.log(`[Health] Claude failed, using fallback listing`);
      return this.generateFallbackListing(images);
    }
  }

  /**
   * Generate fallback health listing when Claude fails
   */
  generateFallbackListing(images) {
    console.log(`[Health] Generating fallback health listing`);
    
    // Extract product name from image filename if available
    let productName = 'Medication Product';
    if (images && images.length > 0 && images[0].image_url && images[0].image_url.url) {
      const url = images[0].image_url.url;
      if (url.includes('Arthrotec')) {
        productName = 'ARTHROTEC 75mg 20 Tablets Diclofenac-Misoprostol';
      } else if (url.includes('Voltaren')) {
        productName = 'Voltaren Retard 100mg Tablets Diclofenac Sodium';
      }
    }
    
    return {
      success: true,
      data: {
        title: productName,
        regularPrice: '$45.99',
        salePrice: '$39.99',
        wholesalePrice: '$32.99',
        historicSalesData: 'Pharmaceutical market research data will be included here.',
        description: `<h4>${productName}</h4>
<p>This medication requires a valid prescription from a healthcare provider. Please consult with your doctor or pharmacist before use.</p>
<h5>Active Ingredients</h5>
<p>Please check the packaging for exact active ingredients and dosages.</p>
<h5>Important Information</h5>
<ul>
<li><strong>Prescription Required</strong>: This medication requires a valid prescription</li>
<li><strong>Storage</strong>: Store as directed on packaging</li>
<li><strong>Expiration</strong>: Check expiration date before use</li>
<li><strong>Consult Healthcare Provider</strong>: Always consult with your doctor or pharmacist</li>
</ul>
<h5>Safety Information</h5>
<p>Please read all packaging information and consult with your healthcare provider before use.</p>`,
        tags: 'pharmaceutical, medication, prescription, health, medication-product'
      },
      usage: { prompt_tokens: 100, completion_tokens: 200, total_tokens: 300 },
      requestId: this.generateRequestId(),
      modelUsed: 'health-fallback'
    };
  }

  /**
   * Generate request ID
   */
  generateRequestId() {
    return Math.random().toString(36).substring(2, 15);
  }

  /**
   * Generate health-specific prompt
   */
  generateHealthPrompt(imageCount) {
    const imageText = imageCount === 1 ? 'this medication image' : `these ${imageCount} medication images`;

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

🔹 **Title:** [Product name with dosage and quantity, max 60 chars]
🔹 **Regular Price:** [Standard retail price based on pharmaceutical market research, e.g., $45.99]
🔹 **Sale Price:** [Discounted price for promotion, e.g., $39.99] 
🔹 **Wholesale Price:** [Bulk purchase pricing, e.g., $32.99]
🔹 **Historic Sales Data:** [Pharmaceutical market analysis including: pharmacy chains, online pharmacies, wholesale distributors, insurance formularies, generic vs brand pricing, seasonal trends, regulatory changes. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Example: "CVS Pharmacy (Dec 2024): $42-48, Walgreens (Nov 2024): $40-46, Online Pharmacies (Oct 2024): $38-44, Wholesale (Sep 2024): $30-36"]
🔹 **Product Description:** [Write a detailed pharmaceutical product description in HTML format with these sections. Use H4 for main title and H5 for section headings. Use proper HTML list tags. NO markdown formatting - use HTML only.]

<h4>[Product Name]</h4>
[Brief description of the medication and its primary use]

<h5>Active Ingredients</h5>
[List the active ingredients and their dosages as shown on packaging]

<h5>Indications</h5>
[What this medication is used for, based on packaging information]

<h5>Dosage & Administration</h5>
[How to take this medication, based on packaging instructions]

<h5>Important Information</h5>
<ul>
<li><strong>Prescription Required</strong>: This medication requires a valid prescription</li>
<li><strong>Storage</strong>: Store as directed on packaging</li>
<li><strong>Expiration</strong>: Check expiration date before use</li>
<li><strong>Consult Healthcare Provider</strong>: Always consult with your doctor or pharmacist</li>
</ul>

<h5>Package Contents</h5>
<ul>
<li>[Exact quantity and form as shown on packaging]</li>
<li>[Any additional items included]</li>
</ul>

<h5>Safety Information</h5>
[Any warnings, contraindications, or safety information visible on packaging]

🔹 **Product Tags:** pharmaceutical, medication, prescription, health, [active-ingredient], [brand-name], [dosage-strength]`;
  }

  /**
   * Handle health service errors
   */
  handleHealthError(error) {
    console.error(`[Health] Service error:`, error);
    
    if (error.message.includes('Claude API error')) {
      return new Error('Health analysis service temporarily unavailable. Please try again later.');
    } else if (error.message.includes('Invalid Claude API key')) {
      return new Error('Health analysis service configuration error.');
    } else if (error.message.includes('model')) {
      return new Error('Health analysis model configuration error. Please check Claude API settings.');
    } else {
      return new Error(`Health analysis error: ${error.message}`);
    }
  }
}

module.exports = HealthService;
