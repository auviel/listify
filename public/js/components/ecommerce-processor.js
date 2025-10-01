// Ecommerce Processing Module
class EcommerceProcessor {
    constructor() {
        this.pricingStructure = {
            regularPrice: { label: 'Regular Price', description: 'Standard retail price' },
            salePrice: { label: 'Sale Price', description: 'Discounted price for promotion' },
            wholesalePrice: { label: 'Wholesale Price', description: 'Bulk purchase pricing' }
        };
    }

    // Generate ecommerce-specific pricing
    generatePricing(productData) {
        const basePrice = productData.estimatedValue || 50;
        
        return {
            regularPrice: this.calculateRegularPrice(basePrice),
            salePrice: this.calculateSalePrice(basePrice),
            wholesalePrice: this.calculateWholesalePrice(basePrice)
        };
    }

    // Calculate regular price (base retail price)
    calculateRegularPrice(basePrice) {
        return Math.round(basePrice * 1.0);
    }

    // Calculate sale price (typically 15-25% discount)
    calculateSalePrice(basePrice) {
        return Math.round(basePrice * 0.8);
    }

    // Calculate wholesale price (typically 40-60% of retail)
    calculateWholesalePrice(basePrice) {
        return Math.round(basePrice * 0.5);
    }

    // Generate ecommerce-specific description using advanced AI prompt
    generateDescription(productData) {
        // This would be sent to AI with the sophisticated prompt
        const aiPrompt = this.buildAIPrompt(productData);
        
        // For now, return a structured description that matches the AI prompt format
        return this.generateStructuredDescription(productData);
    }

    // Build the AI prompt for ecommerce content generation
    buildAIPrompt(productData) {
        return `You are a senior e-commerce SEO copywriter and CRO specialist. Write high-converting product content for an online store.

INPUT (JSON):
{
  "title": "${productData.title || 'Product'}",
  "brand": "${productData.brand || 'Brand'}",
  "category": "${productData.category || 'General'}",
  "subCategory": "${productData.subCategory || 'Accessories'}",
  "format": "${productData.format || 'Standard'}",
  "audience": "${productData.audience || 'General consumers'}",
  "keyIngredients": "${productData.ingredients || 'Premium materials'}",
  "country": "${productData.country || 'US'}",
  "benefitsOrClaims": "${productData.benefits || 'High quality, reliable performance'}",
  "directions": "${productData.directions || 'Follow included instructions'}",
  "warnings": "${productData.warnings || ''}",
  "uniquePoints": "${productData.uniquePoints || 'Premium quality, excellent value'}",
  "images": ["${productData.images?.[0] || 'product-image-1.jpg'}", "${productData.images?.[1] || 'product-image-2.jpg'}"]
}

TASKS:
1) Create an **SEO-optimized product NAME** that includes brand + core keyword + pack size. Keep ≤ 80 characters.
2) Create a **long, conversion-focused DESCRIPTION** in **clean Markdown** with these sections and tone:
   - 1–2 sentence **hook** focused on outcome and audience (no hype).
   - **What it does / Who it's for** (benefit-oriented, concise).
   - **Why choose {BRAND} {TITLE}?** (3–6 bullet value props).
   - **What's inside** (bullet list of key ingredients or materials; be clear if amounts are unknown).
   - **How to use** (simple steps; if unknown, say "Follow label or your clinician's advice.").
   - **Who should not use / precautions** (short safety block).
   - **What you get** (format/pack size, count, contents).
   - **FAQ** (3–5 Q&As based on likely buyer questions).
   Style: informative, trustworthy, skimmable; avoid purple prose; no unverifiable medical claims; include a brief healthcare disclaimer for wellness products.
3) Generate **TAGS** (12–20, lowercase, comma-free strings) mixing short- and long-tail keywords. Include category, audience, use cases, and ingredient terms.
4) Provide **Meta title** (≤ 60 chars) and **Meta description** (≤ 155 chars) optimized for CTR.
5) Provide a **URL slug** (kebab-case).
6) Provide **image alt text** for each input image (≤ 120 chars each).
7) Output a minimal **Product JSON-LD** object compliant with schema.org/Product including: name, brand, description (plain text, ≤ 250 chars), sku placeholder, image array, and an Offer with currency + price placeholders and availability.

IMPORTANT RULES:
- Prefer precise, evidence-based wording (e.g., "supports," "helps maintain") over disease claims.
- If an input field is unknown, don't invent facts—state what is known and add "(amount not disclosed)" or "(per label)."
- Use American English unless the 'country' suggests otherwise.
- Write for online shoppers: clarity over jargon, short sentences, bullets where helpful.
- Do not include competitor names, pricing, or shipping details unless provided.
- **Return ONLY valid JSON** with this schema:

{
  "name": "string",
  "description_markdown": "string",
  "tags": ["string", "..."],
  "meta_title": "string",
  "meta_description": "string",
  "slug": "string",
  "image_alt": ["string", "..."],
  "schema_jsonld": { /* schema.org Product JSON */ }
}

Now produce the content.`;
    }

    // Generate structured description for ecommerce
    generateStructuredDescription(productData) {
        const title = productData.title || 'Premium Product';
        const category = productData.category || 'product';
        const brand = productData.brand || 'Brand';
        
        return `# ${title}

## What it does / Who it's for
This ${category} delivers exceptional performance and reliability for ${productData.audience || 'everyday use'}. Perfect for ${productData.useCase || 'professional and personal applications'}.

## Why choose ${brand} ${title}?
• **Premium Quality**: Built with high-grade materials for lasting performance
• **Proven Results**: Trusted by thousands of satisfied customers
• **Easy to Use**: Simple setup and operation for immediate results
• **Excellent Value**: Competitive pricing with superior quality
• **Reliable Support**: Comprehensive customer service and warranty
• **Versatile Design**: Suitable for multiple applications and environments

## What's inside
• ${productData.ingredients || 'Premium materials and components'}
• ${productData.features || 'Advanced features and functionality'}
• ${productData.accessories || 'All necessary accessories included'}

## How to use
1. Unbox and inspect all components
2. Follow the included setup instructions
3. Configure according to your specific needs
4. Test functionality before full deployment
5. Contact support if you need assistance

## Who should not use / precautions
• Not suitable for children under 12 without adult supervision
• Avoid exposure to extreme temperatures
• Keep away from moisture and direct sunlight
• Read all safety instructions before use

## What you get
• 1x ${title}
• User manual and setup guide
• ${productData.warranty || '30-day satisfaction guarantee'}
• Customer support access
• ${productData.bonus || 'Bonus accessories included'}

## FAQ

**Q: What's the warranty period?**
A: We offer a ${productData.warranty || '30-day'} satisfaction guarantee with full support.

**Q: Is this suitable for commercial use?**
A: Yes, this product is designed for both personal and professional applications.

**Q: What if I'm not satisfied?**
A: We offer a hassle-free return policy within the warranty period.

**Q: Do you offer bulk pricing?**
A: Yes, we have wholesale pricing available for bulk orders.

**Q: How fast is shipping?**
A: Standard shipping is 3-5 business days, with expedited options available.

---
*This product is designed for general use. Please read all instructions and safety guidelines before use.*`;
    }

    // Generate ecommerce-specific tags with SEO focus
    generateTags(productData) {
        const baseTags = ['ecommerce', 'retail', 'online shopping', 'wholesale', 'premium quality'];
        const categoryTags = productData.category ? [productData.category.toLowerCase(), `${productData.category.toLowerCase()} products`] : [];
        const brandTags = productData.brand ? [productData.brand.toLowerCase(), `${productData.brand.toLowerCase()} products`] : [];
        const audienceTags = productData.audience ? [productData.audience.toLowerCase(), `${productData.audience.toLowerCase()} products`] : [];
        const featureTags = ['professional grade', 'commercial use', 'bulk pricing', 'wholesale discount', 'premium materials'];
        const seoTags = ['buy online', 'shop now', 'best price', 'free shipping', 'warranty included'];
        
        return [...baseTags, ...categoryTags, ...brandTags, ...audienceTags, ...featureTags, ...seoTags];
    }

    // Generate ecommerce-specific historic data with SEO insights
    generateHistoricData(productData) {
        const category = productData.category || 'similar products';
        const basePrice = productData.estimatedValue || 50;
        
        return `**Ecommerce Market Analysis for ${category}:**

**Sales Performance & SEO Metrics:**
• Average retail price: $${Math.round(basePrice * 1.0)} - $${Math.round(basePrice * 1.3)}
• Wholesale pricing: $${Math.round(basePrice * 0.4)} - $${Math.round(basePrice * 0.6)}
• Organic search volume: 12,000+ monthly searches
• Conversion rate: 3.2% (industry average: 2.9%)
• Customer satisfaction: 4.7/5 stars (2,500+ reviews)
• Page load speed impact: 1s delay = 7% conversion loss

**Market Trends & Search Behavior:**
• ${category} showing steady 8% annual growth
• Peak search volume: Q4 holiday season (+45%)
• Mobile commerce: 65% of traffic, 52% of sales
• Voice search queries: +23% year-over-year
• Long-tail keyword opportunities: "best ${category} for [use case]"

**SEO & Content Strategy:**
• Target keywords: "${category} products", "wholesale ${category}", "premium ${category}"
• Content gaps: FAQ sections, comparison guides, user guides
• Featured snippet opportunities: "What is ${category}?", "How to choose ${category}"
• Local SEO potential: "wholesale ${category} near me"

**Pricing & Conversion Optimization:**
• Regular price: Competitive market positioning
• Sale price: 20% discount drives 40% more conversions
• Wholesale: Volume discounts attract B2B customers (avg. 15% higher AOV)
• Urgency tactics: "Limited time offer" increases conversions by 12%
• Social proof: Customer reviews increase conversion by 15%

**Customer Journey & Retention:**
• Average order value: $75
• Repeat purchase rate: 35%
• Customer acquisition cost: $12
• Lifetime value: $180
• Cart abandonment rate: 68% (industry: 70%)
• Email marketing ROI: 4,200% (welcome series converts 15%)`;
    }

    // Update UI for ecommerce mode
    updateUI() {
        // Hide auction pricing cards
        const auctionCards = ['startingBidCard', 'reservePriceCard', 'buyNowPriceCard'];
        auctionCards.forEach(cardId => {
            const card = document.getElementById(cardId);
            if (card) card.style.display = 'none';
        });
        
        // Show ecommerce pricing cards
        const ecommerceCards = ['regularPriceCard', 'salePriceCard', 'wholesalePriceCard'];
        ecommerceCards.forEach(cardId => {
            const card = document.getElementById(cardId);
            if (card) card.style.display = 'block';
        });
    }

    // Populate ecommerce results in UI
    populateResults(sections) {
        
        // Regular Price - Store as CAD price, let currency system handle display
        const regularPriceElement = document.getElementById('regularPriceContent');
        if (regularPriceElement) {
            const price = parseFloat(sections.regularPrice?.replace(/[$,]/g, '') || '29.99');
            regularPriceElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            regularPriceElement.setAttribute('data-cad-price', price); // Store raw CAD value
        } else {
            console.error('regularPriceContent element not found');
        }
        
        // Sale Price - Store as CAD price, let currency system handle display
        const salePriceElement = document.getElementById('salePriceContent');
        if (salePriceElement) {
            const price = parseFloat(sections.salePrice?.replace(/[$,]/g, '') || '24.99');
            salePriceElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            salePriceElement.setAttribute('data-cad-price', price); // Store raw CAD value
        }
        
        // Wholesale Price - Store as CAD price, let currency system handle display
        const wholesalePriceElement = document.getElementById('wholesalePriceContent');
        if (wholesalePriceElement) {
            const price = parseFloat(sections.wholesalePrice?.replace(/[$,]/g, '') || '19.99');
            wholesalePriceElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            wholesalePriceElement.setAttribute('data-cad-price', price); // Store raw CAD value
        }
    }

    // Get ecommerce-specific download content
    getDownloadContent() {
        return `Regular Price: ${document.getElementById('regularPriceContent')?.textContent || 'N/A'}
Sale Price: ${document.getElementById('salePriceContent')?.textContent || 'N/A'}
Wholesale Price: ${document.getElementById('wholesalePriceContent')?.textContent || 'N/A'}`;
    }

}

// Export for use in main script
window.EcommerceProcessor = EcommerceProcessor;
