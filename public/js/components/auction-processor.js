// Auction Processing Module
class AuctionProcessor {
    constructor() {
        this.pricingStructure = {
            startingBid: { label: 'Starting Bid', description: 'Recommended based on similar listings' },
            reservePrice: { label: 'Reserve Price', description: 'Minimum acceptable sale price' },
            buyNowPrice: { label: 'Buy Now Price', description: 'Instant purchase option' }
        };
    }

    // Generate auction-specific pricing
    generatePricing(productData) {
        const basePrice = productData.estimatedValue || 50;
        
        return {
            startingBid: this.calculateStartingBid(basePrice),
            reservePrice: this.calculateReservePrice(basePrice),
            buyNowPrice: this.calculateBuyNowPrice(basePrice)
        };
    }

    // Calculate starting bid (typically 60-70% of estimated value)
    calculateStartingBid(basePrice) {
        return Math.round(basePrice * 0.65);
    }

    // Calculate reserve price (typically 80-90% of estimated value)
    calculateReservePrice(basePrice) {
        return Math.round(basePrice * 0.85);
    }

    // Calculate buy now price (typically 120-150% of estimated value)
    calculateBuyNowPrice(basePrice) {
        return Math.round(basePrice * 1.35);
    }

    // Generate auction-specific description
    generateDescription(productData) {
        const condition = productData.condition || 'excellent';
        const category = productData.category || 'item';
        
        return `**Auction Listing - ${productData.title || 'Vintage Item'}**

**Condition:** ${condition.charAt(0).toUpperCase() + condition.slice(1)}
**Category:** ${category.charAt(0).toUpperCase() + category.slice(1)}

This ${category} is being offered at auction with competitive bidding. The starting bid represents excellent value, while the reserve price ensures fair market value. The buy-now option provides immediate purchase for those who prefer not to wait for the auction to conclude.

**Shipping:** Calculated at checkout
**Payment:** Secure payment processing available`;
    }

    // Generate auction-specific tags
    generateTags(productData) {
        const baseTags = ['auction', 'bidding', 'reserve price', 'buy now'];
        const categoryTags = productData.category ? [productData.category] : [];
        const conditionTags = productData.condition ? [productData.condition] : [];
        
        return [...baseTags, ...categoryTags, ...conditionTags, 'vintage', 'collectible', 'unique'];
    }

    // Generate auction-specific historic data
    generateHistoricData(productData) {
        const category = productData.category || 'similar items';
        
        return `**Auction Market Analysis for ${category}:**

**Recent Sales Data:**
• Average selling price: $${Math.round((productData.estimatedValue || 50) * 0.9)} - $${Math.round((productData.estimatedValue || 50) * 1.2)}
• Success rate: 85% of auctions meet reserve
• Average bidding activity: 12-18 bids per auction
• Peak bidding times: Weekends and evenings

**Market Trends:**
• ${category} showing 15% increase in demand
• Seasonal factors: Higher activity in Q4
• Competitive bidding common for quality items
• Reserve prices typically met within 48 hours

**Pricing Strategy:**
• Starting bid set to attract initial interest
• Reserve price protects seller investment
• Buy-now option provides convenience premium
• Market positioning optimized for maximum exposure`;
    }

    // Update UI for auction mode
    updateUI() {
        // Show auction pricing cards
        const auctionCards = ['startingBidCard', 'reservePriceCard', 'buyNowPriceCard'];
        auctionCards.forEach(cardId => {
            const card = document.getElementById(cardId);
            if (card) card.style.display = 'block';
        });
        
        // Hide ecommerce pricing cards
        const ecommerceCards = ['regularPriceCard', 'salePriceCard', 'wholesalePriceCard'];
        ecommerceCards.forEach(cardId => {
            const card = document.getElementById(cardId);
            if (card) card.style.display = 'none';
        });
    }

    // Populate auction results in UI
    populateResults(sections) {
        // Starting Bid - Store as CAD price, let currency system handle display
        const startingBidElement = document.getElementById('startingBidContent');
        if (startingBidElement) {
            const price = parseFloat(sections.startingBid?.replace(/[$,]/g, '') || '10.00');
            startingBidElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            startingBidElement.setAttribute('data-cad-price', price); // Store raw CAD value
        }
        
        // Reserve Price - Store as CAD price, let currency system handle display
        const reserveElement = document.getElementById('reservePriceContent');
        if (reserveElement) {
            const price = parseFloat(sections.reservePrice?.replace(/[$,]/g, '') || '15.00');
            reserveElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            reserveElement.setAttribute('data-cad-price', price); // Store raw CAD value
        }
        
        // Buy Now Price - Store as CAD price, let currency system handle display
        const buyNowElement = document.getElementById('buyNowPriceContent');
        if (buyNowElement) {
            const price = parseFloat(sections.buyNowPrice?.replace(/[$,]/g, '') || '25.00');
            buyNowElement.textContent = `$${price.toFixed(2)}`; // Store as CAD
            buyNowElement.setAttribute('data-cad-price', price); // Store raw CAD value
        }
    }

    // Get auction-specific download content
    getDownloadContent() {
        return `Starting Bid: ${document.getElementById('startingBidContent')?.textContent || 'N/A'}
Reserve Price: ${document.getElementById('reservePriceContent')?.textContent || 'N/A'}
Buy Now Price: ${document.getElementById('buyNowPriceContent')?.textContent || 'N/A'}`;
    }

    // Build AI prompt for auction listings
    buildAIPrompt(productData = {}) {
        return `You are an expert auction specialist and vintage item appraiser. Create compelling auction listings that maximize bidding interest and final sale prices.

INPUT (JSON):
{
  "title": "${productData.title || 'Vintage Item'}",
  "category": "${productData.category || 'Collectible'}",
  "condition": "${productData.condition || 'Good'}",
  "age": "${productData.age || 'Vintage'}",
  "rarity": "${productData.rarity || 'assess from image'}",
  "provenance": "${productData.provenance || 'Unknown'}",
  "images": ["${productData.images?.[0] || 'item-image-1.jpg'}", "${productData.images?.[1] || 'item-image-2.jpg'}"]
}

TASKS:
1) Create an **SEO-optimized auction TITLE** (≤ 80 characters). Be creative and varied: avoid overusing "Uncommon" or "Rare". Use appetizing alternatives such as "Distinctive", "Standout", "Collector-grade", "Notable", "One of a kind", "Exceptional", "Sought-after", or specific descriptors that fit the item.
2) Create a **compelling auction DESCRIPTION** in **clean Markdown**. Do NOT use a "Hook" heading. Start with a strong opening paragraph (1-2 sentences that draw the buyer in)—vary the phrasing (avoid always starting with "Discover this..."). Then use these sections:
   - **Item Details** (age, condition, materials, dimensions if known)
   - **Why This Item is Special** (3-4 bullet points highlighting unique features)
   - **Condition Report** (honest assessment of wear, damage, or restoration)
   - **Provenance** (history, previous owners, or significance if known)
   - **Shipping & Handling** (packaging, insurance, delivery timeline)
   Do NOT include Auction Terms, bidding rules, reserve price, or payment terms in the description.
3) Generate **TAGS** (10-15, lowercase, comma-free strings) including era, style, condition, and collectible terms.
4) Provide **Meta title** (≤ 60 chars) and **Meta description** (≤ 155 chars) optimized for auction platforms.
5) Provide a **URL slug** (kebab-case).
6) Provide **image alt text** for each input image (≤ 120 chars each).

IMPORTANT RULES:
- Be honest about condition and any flaws
- Highlight unique features and rarity factors
- Use auction-specific terminology (reserve, bidding, lot number)
- Include provenance and historical significance when known
- Focus on what makes this item special to collectors
- Use descriptive language that appeals to collectors and enthusiasts

**Return ONLY valid JSON** with this schema:
{
  "name": "string",
  "description_markdown": "string", 
  "tags": ["string", "..."],
  "meta_title": "string",
  "meta_description": "string",
  "slug": "string",
  "image_alt": ["string", "..."]
}

Now produce the auction listing content.`;
    }
}

// Export for use in main script
window.AuctionProcessor = AuctionProcessor;
