const express = require('express');
const multer = require('multer');
const path = require('path');
const OpenAI = require('openai');
const cors = require('cors');
const { put } = require('@vercel/blob');

// Try to load Sharp, but make it optional for deployment
let sharp;
try {
    sharp = require('sharp');
} catch (error) {
    console.warn('Sharp not available, using fallback compression');
    sharp = null;
}
require('dotenv').config({ path: ['.env.local', '.env'] });

const app = express();
const PORT = process.env.PORT || 3000;

// Vercel Blob Storage configuration
const BLOB_READ_WRITE_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;

if (BLOB_READ_WRITE_TOKEN) {
    console.log('✅ Vercel Blob Storage: Configured');
} else {
    console.warn('⚠️ Vercel Blob Storage: No token provided');
}

// Set server timeout
app.use((req, res, next) => {
    // Set timeout for all requests to 3 minutes
    req.setTimeout(180000); // 3 minutes
    res.setTimeout(180000); // 3 minutes
    next();
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increase JSON payload limit
app.use(express.urlencoded({ limit: '50mb', extended: true })); // Increase URL-encoded payload limit
app.use(express.static('public'));

// Serve static files
app.use(express.static('public'));

// OpenAI configuration with timeout
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    timeout: 120000, // 2 minutes timeout
    maxRetries: 3, // Retry failed requests up to 3 times
});

// Market research utilities (placeholder for future web scraping integration)
const marketResearch = {
    // This function can be extended to actually scrape auction sites
    // For now, it provides guidance to the AI on what to research
    getResearchGuidance: (productType) => {
        const platforms = [
            'eBay completed sales',
            'Heritage Auctions recent results',
            'LiveAuctioneers comparable items',
            'WorthPoint price database',
            'Antique Trader market reports'
        ];
        
        return {
            platforms: platforms,
            guidance: `Research recent sales of similar ${productType} items on these platforms. Look for items with comparable age, condition, rarity, and provenance. Consider seasonal trends and current market conditions.`
        };
    }
};

// Upload image to Vercel Blob Storage
async function uploadToBlobStorage(buffer, filename, contentType) {
    if (!BLOB_READ_WRITE_TOKEN) {
        throw new Error('Blob storage not configured');
    }
    
    try {
        const blob = await put(filename, buffer, {
            access: 'public',
            token: BLOB_READ_WRITE_TOKEN,
            contentType: contentType
        });
        
        console.log(`Image uploaded to blob storage: ${blob.url}`);
        return blob.url;
    } catch (error) {
        console.error('Blob storage upload failed:', error);
        throw new Error('Failed to upload image to storage');
    }
}

// Image compression utility
async function compressImage(buffer, maxWidth = 1920, quality = 85) {
    // If Sharp is not available, return original buffer
    if (!sharp) {
        console.log('Sharp not available, skipping compression');
        return buffer;
    }
    
    try {
        const compressedBuffer = await sharp(buffer)
            .resize(maxWidth, null, { 
                withoutEnlargement: true,
                fit: 'inside'
            })
            .jpeg({ 
                quality: quality,
                progressive: true
            })
            .toBuffer();
        
        console.log(`Image compressed: ${buffer.length} -> ${compressedBuffer.length} bytes (${Math.round((1 - compressedBuffer.length / buffer.length) * 100)}% reduction)`);
        return compressedBuffer;
    } catch (error) {
        console.error('Image compression failed:', error);
        return buffer; // Return original if compression fails
    }
}

// Multer configuration for file uploads
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: {
        fileSize: 20 * 1024 * 1024, // 20MB limit
        files: 10 // Max 10 files
    },
    fileFilter: (req, file, cb) => {
        // Check file type - allow images and HEIC files (which may not have correct mimetype)
        const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif'];
        
        const hasValidMimeType = allowedTypes.includes(file.mimetype);
        const hasValidExtension = allowedExtensions.some(ext => 
            file.originalname.toLowerCase().endsWith(ext)
        );
        
        if (hasValidMimeType || hasValidExtension) {
            cb(null, true);
        } else {
            cb(new Error('Only image files (PNG, JPEG, GIF, WebP, HEIC) are allowed!'), false);
        }
    }
});

// Rate limiting middleware
const rateLimit = require('express-rate-limit');
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // Limit each IP to 10 requests per windowMs
    message: 'Too many requests from this IP, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});
app.use('/api/generate', limiter);

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Handle root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API endpoint for generating listings
app.post('/api/generate', upload.array('images', 10), async (req, res) => {
    const startTime = Date.now();
    let requestId = Math.random().toString(36).substr(2, 9);
    
    try {
        console.log(`[${requestId}] Starting image processing request`);
        
        if (!req.files || req.files.length === 0) {
            console.log(`[${requestId}] No images uploaded`);
            return res.status(400).json({ error: 'No images uploaded' });
        }

        // Validate file sizes and types
        const maxFileSize = 20 * 1024 * 1024; // 20MB
        const invalidFiles = req.files.filter(file => 
            file.size > maxFileSize || 
            (!file.mimetype.startsWith('image/') && 
             !file.originalname.toLowerCase().endsWith('.heic') && 
             !file.originalname.toLowerCase().endsWith('.heif'))
        );
        
        if (invalidFiles.length > 0) {
            console.log(`[${requestId}] Invalid files detected:`, invalidFiles.map(f => ({ name: f.originalname, size: f.size, type: f.mimetype })));
            return res.status(400).json({ error: 'Invalid file type or size. Please upload images under 20MB.' });
        }

        // Upload images to Vercel Blob Storage and get URLs for AI analysis
        const images = await Promise.all(req.files.map(async (file, index) => {
            try {
                // Generate unique filename
                const timestamp = Date.now();
                const fileExtension = file.originalname.split('.').pop() || 'jpg';
                const filename = `auviel-${timestamp}-${index}.${fileExtension}`;
                
                // Upload to blob storage
                const imageUrl = await uploadToBlobStorage(file.buffer, filename, file.mimetype);
                
                return {
                    type: 'image_url',
                    image_url: {
                        url: imageUrl
                    }
                };
            } catch (error) {
                console.error(`Failed to upload image ${index}:`, error);
                // Fallback to base64 if blob storage fails
                const compressedBuffer = await compressImage(file.buffer);
                return {
                    type: 'image_url',
                    image_url: {
                        url: `data:image/jpeg;base64,${compressedBuffer.toString('base64')}`
                    }
                };
            }
        }));

        console.log(`[${requestId}] Processing ${images.length} images for AI analysis`);
        console.log(`[${requestId}] Image formats:`, req.files.map(f => ({ name: f.originalname, mimeType: f.mimetype, size: f.size })));
        console.log(`[${requestId}] Total payload size: ${JSON.stringify(images).length} characters`);

        // Get business type from request
        const businessType = req.body.businessType || 'auction';
        console.log(`[${requestId}] Business type: ${businessType}`);
        
        // Prepare the prompt - simplified and direct
        const imageCount = images.length;
        const imageText = imageCount === 1 ? 'this image' : `these ${imageCount} images`;
        
        // Generate different prompts based on business type
        let prompt;
        if (businessType === 'ecommerce') {
            prompt = `You are an expert ecommerce copywriter and conversion optimization specialist. Generate a high-converting product listing for ${imageText}. 

CRITICAL: Perform DEEP RESEARCH and analysis of this product. Extract ALL available information from the images including:
- Brand name, model, and any visible text
- Materials, construction, and build quality
- Dimensions, size, and specifications visible
- Features, components, and accessories
- Target audience and use cases
- Quality indicators and premium elements
- Any certifications, awards, or special designations
- Packaging and presentation details

Use this exact format:

🔹 **Title:** [SEO-optimized product title, max 60 chars]
🔹 **Regular Price:** [Standard retail price based on market research, e.g., $29.99]
🔹 **Sale Price:** [Discounted price for promotion, e.g., $24.99] 
🔹 **Wholesale Price:** [Bulk purchase pricing, e.g., $19.99]
🔹 **Historic Sales Data:** [Ecommerce market analysis including: Amazon, eBay, Shopify stores, wholesale platforms, competitor pricing, seasonal trends, conversion rates, customer reviews, market demand. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "Amazon (Dec 2024): $25-35, eBay (Nov 2024): $20-30, Shopify stores (Oct 2024): $28-40, Wholesale platforms (Sep 2024): $15-25"]
🔹 **Product Description:** [Write a COMPREHENSIVE, detailed ecommerce description with these sections using ## for headings]

## What it does / Who it's for
[2-3 sentences introducing the product and target audience with emotional appeal and specific benefits]

## Product Details & Specifications
[COMPREHENSIVE description of what the product is, its features, materials, dimensions, specifications, build quality, and any unique characteristics. Include ALL details visible in the images]

## Why choose this product?
[4-8 bullet points highlighting key value propositions, benefits, and competitive advantages. Focus on emotional benefits and outcomes]

## What's inside / What you get
[Detailed bullet list of ALL components, accessories, materials, ingredients, or features included. Be specific about quantities, sizes, and quality]

## How to use / Instructions
[Simple, clear steps for product usage with specific guidance. If unknown, say "Follow included instructions or consult with a professional."]

## Who should not use / Important precautions
[Comprehensive safety block with any warnings, restrictions, age limits, or medical considerations]

## Quality & Trust indicators
[Highlight any certifications, awards, brand reputation, warranty information, customer satisfaction data, or quality guarantees]

## Perfect for / Ideal use cases
[Specific scenarios, situations, or people who would benefit most from this product]

## Why buy from us / What makes us different
[2-3 sentences about service, support, guarantees, or unique value proposition]

🔹 **Product Tags:** [15-20 relevant ecommerce tags, comma-separated, focusing on product category, benefits, target audience, and SEO keywords]

Write the description in clear, engaging paragraphs. Use ## for section headings. Make it informative, persuasive, and optimized for conversions. Include emotional triggers, social proof elements, and urgency where appropriate.

Pricing Strategy: Research recent comparable sales on major ecommerce platforms (Amazon, eBay, Shopify, wholesale platforms, etc.) and consider:
- Recent sale prices for similar products (last 6-12 months)
- Brand positioning and market segment
- Seasonal demand trends
- Platform-specific pricing differences
- Regular price should be competitive with market leaders
- Sale price should be 15-25% discount to drive conversions
- Wholesale price should be 40-60% of retail for B2B customers

Market Research Instructions:
1. Search for similar products with comparable features, brand positioning, and target market
2. Look at completed sales, not just asking prices
3. Consider the impact of current market conditions and trends
4. Analyze customer reviews and ratings for insights
5. Research competitor pricing strategies and positioning
6. Factor in seasonal variations (holidays, shopping seasons)
7. Account for platform differences (Amazon vs. independent stores vs. wholesale)

Always base pricing on actual market data when available, not just estimates. If specific data isn't available, explain what factors you considered in your pricing strategy.`;
        } else if (businessType === 'autos') {
            prompt = `Generate an automotive listing for ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized vehicle title, max 60 chars]
🔹 **Market Value:** [Current market value based on research, e.g., $15,000]
🔹 **Asking Price:** [Competitive asking price, e.g., $18,500] 
🔹 **Trade Value:** [Trade-in value estimate, e.g., $12,000]
🔹 **Historic Sales Data:** [Automotive market analysis including: AutoTrader, Cars.com, CarGurus, KBB, Edmunds, recent sales data, similar vehicles, condition factors, mileage impact, seasonal trends. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "AutoTrader (Dec 2024): $14,000-18,000, Cars.com (Nov 2024): $15,500-19,000, CarGurus (Oct 2024): $13,000-17,000, KBB (Sep 2024): $15,000-20,000"]
🔹 **Product Description:** [Write a detailed automotive description with these sections using ## for headings]

## Vehicle Overview
[2-3 sentences introducing the vehicle and its key features]

## Vehicle Details
[Describe the vehicle specifications, features, condition, mileage, history]

## Performance & Features
[Highlight key performance characteristics and notable features]

## Market Analysis
[Include pricing insights based on comparable sales, condition factors, and current market trends. Reference specific sales data when possible.]

## Perfect For
[Who would want this vehicle and why]

## Maintenance History
[Any known maintenance records or service history]

🔹 **Product Tags:** [15-20 relevant automotive tags, comma-separated]

Write the description in clear paragraphs. Use ## for section headings. Make it informative and engaging for car buyers.

Pricing Strategy: Research recent comparable sales on major automotive platforms (AutoTrader, Cars.com, CarGurus, KBB, Edmunds, etc.) and consider:
- Recent sale prices for similar vehicles (last 6-12 months)
- Vehicle condition, mileage, and history factors
- Seasonal market trends
- Platform-specific pricing differences
- Market value should reflect current market conditions
- Asking price should be competitive but allow for negotiation
- Trade value should reflect dealer acquisition costs

Market Research Instructions:
1. Search for similar vehicles with comparable year, make, model, mileage, and condition
2. Look at completed sales, not just asking prices
3. Consider the impact of current market conditions and trends
4. Factor in seasonal variations (winter vs. summer, holiday seasons)
5. Account for platform differences (dealer vs. private party vs. auction)

Always base pricing on actual market data when available, not just estimates. If specific data isn't available, explain what factors you considered in your pricing strategy.`;
        } else {
            // Default auction prompt
            prompt = `Generate a product listing for ${imageText}. Use this exact format:

🔹 **Title:** [SEO-optimized title, max 60 chars]
🔹 **Starting Bid:** [Competitive starting price based on market research, e.g., $15.00]
🔹 **Reserve Price:** [Fair reserve price based on market data, e.g., $25.00] 
🔹 **Buy Now Price:** [Attractive buy-now price based on market analysis, e.g., $45.00]
🔹 **Historic Sales Data:** [Comprehensive market research including: eBay completed listings (last 6 months), Heritage Auctions, LiveAuctioneers, Sotheby's, international auction houses, similar condition/age/rarity items, seasonal trends, market fluctuations. Provide 3-5 recent comparable sales with dates, platforms, and price ranges. Include both high and low outliers for context. Example: "eBay (Dec 2024): $28-45, Heritage Auctions (Nov 2024): $35-60, LiveAuctioneers (Oct 2024): $22-38, Sotheby's (Sep 2024): $40-55"]
🔹 **Product Description:** [Write a detailed description with these sections using ## for headings]

## Introduction
[2-3 sentences introducing the product]

## Product Details
[Describe what the product is, its features, materials, dimensions]

## Historical Significance
[Explain the historical or cultural importance]

## Market Analysis
[Include pricing insights based on comparable sales, rarity factors, and current market trends. Reference specific auction results when possible.]

## Perfect For
[Who would want this item and why]

## Care Instructions
[How to maintain and preserve the item]

🔹 **Product Tags:** [15-20 relevant tags, comma-separated]

Write the description in clear paragraphs. Use ## for section headings. Make it informative and engaging.

Pricing Strategy: Research recent comparable sales on major auction platforms (eBay, Heritage Auctions, LiveAuctioneers, WorthPoint, etc.) and consider:
- Recent sale prices for similar items (last 6-12 months)
- Rarity and condition factors
- Seasonal market trends
- Platform-specific pricing differences
- Reserve price should be 15-25% below market value to attract bidders
- Buy-now price should be 20-30% above recent comparable sales for immediate profit
- Starting bid should be 30-40% below market value to generate interest

Market Research Instructions:
1. Search for items with similar age, material, condition, and provenance
2. Look at completed sales, not just asking prices
3. Consider the impact of current market conditions and trends
4. Factor in seasonal variations (holidays, auction seasons)
5. Account for platform differences (eBay vs. specialized auction houses)

Always base pricing on actual market data when available, not just estimates. If specific data isn't available, explain what factors you considered in your pricing strategy.`;
        }

        // Call OpenAI API with timeout handling
        console.log(`[${requestId}] Calling OpenAI API...`);
        const openaiStartTime = Date.now();
        
        const completion = await Promise.race([
            openai.chat.completions.create({
                model: "gpt-4o-mini", // Faster alternative to gpt-4o
                messages: [
                    {
                        role: "user",
                        content: [
                            { type: "text", text: prompt },
                            ...images
                        ]
                    }
                ],
                max_tokens: 2500, // Increased for comprehensive content
                temperature: 0.7, // Slightly higher for more creative, detailed content
            }),
            new Promise((_, reject) => 
                setTimeout(() => reject(new Error('OpenAI API timeout after 2 minutes')), 120000)
            )
        ]);
        
        const openaiDuration = Date.now() - openaiStartTime;
        console.log(`[${requestId}] OpenAI API call completed in ${openaiDuration}ms`);

        const response = completion.choices[0].message.content;
        
        // Log the raw response for debugging
        console.log('Raw OpenAI Response Length:', response.length);
        console.log('Raw OpenAI Response (first 500 chars):', response.substring(0, 500));
        console.log('Raw OpenAI Response (last 500 chars):', response.substring(response.length - 500));

        // Parse the response based on business type
        const sections = parseOpenAIResponse(response, businessType);
        
        // Validate content length
        const wordCount = sections.description ? sections.description.split(/\s+/).length : 0;
        console.log(`Generated description word count: ${wordCount}`);
        
        if (wordCount < 500) {
            console.warn(`Warning: Description is only ${wordCount} words. Consider regenerating for better SEO.`);
        }
        
        // Log the parsed sections for debugging
        console.log('Parsed Sections:', sections);

        const totalDuration = Date.now() - startTime;
        console.log(`[${requestId}] Request completed successfully in ${totalDuration}ms`);

        res.json({
            success: true,
            data: sections,
            usage: completion.usage,
            wordCount: wordCount,
            requestId: requestId,
            processingTime: totalDuration
        });

    } catch (error) {
        const totalDuration = Date.now() - startTime;
        console.error(`[${requestId}] Error generating listing after ${totalDuration}ms:`, error);
        
        // Handle different types of errors
        if (error.message === 'OpenAI API timeout after 2 minutes') {
            res.status(408).json({ 
                error: 'Request timeout. The AI analysis is taking too long. Please try with fewer or smaller images.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else if (error.code === 'insufficient_quota') {
            res.status(429).json({ 
                error: 'API quota exceeded. Please try again later.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else if (error.code === 'invalid_api_key') {
            res.status(401).json({ 
                error: 'Invalid API key. Please check your configuration.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else if (error.code === 'rate_limit_exceeded') {
            res.status(429).json({ 
                error: 'Rate limit exceeded. Please wait a moment before trying again.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else if (error.code === 'invalid_image_format') {
            res.status(400).json({ 
                error: 'Unsupported image format. Please upload images in PNG, JPEG, GIF, or WebP format.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else if (error.message && error.message.includes('timeout')) {
            res.status(408).json({ 
                error: 'Request timeout. Please try again with smaller images or fewer images.',
                requestId: requestId,
                processingTime: totalDuration
            });
        } else {
            res.status(500).json({ 
                error: 'Error generating listing. Please try again.',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined,
                requestId: requestId,
                processingTime: totalDuration
            });
        }
    }
});

// Hybrid data quality assessment function
function assessDataQuality(historicSalesData) {
    if (!historicSalesData || historicSalesData === 'Market research data will be included here.') {
        return 'low';
    }
    
    // Quantity check - count number of sales mentioned
    const salesCount = (historicSalesData.match(/\$/g) || []).length;
    
    // Content quality check
    const hasMultipleSources = /eBay|Heritage|Sotheby|LiveAuction|WorthPoint|Christie/i.test(historicSalesData);
    const hasRecentData = /\d{4}|\d{1,2}\/\d{1,2}|Dec|Nov|Oct|Sep|Aug|Jul|Jun|May|Apr|Mar|Feb|Jan/i.test(historicSalesData);
    const hasPriceRange = /-\$|\$.*-\$|\$\d+-\$\d+|\$\d+ to \$\d+/i.test(historicSalesData);
    const hasPlatforms = /eBay|Heritage|Sotheby|LiveAuction|WorthPoint|Christie|auction/i.test(historicSalesData);
    
    // Scoring system
    let score = 0;
    if (salesCount >= 3) score += 2;
    if (salesCount >= 5) score += 1;
    if (hasMultipleSources) score += 1;
    if (hasRecentData) score += 1;
    if (hasPriceRange) score += 1;
    if (hasPlatforms) score += 1;
    
    if (score >= 5) return 'high';
    if (score >= 3) return 'medium';
    return 'low';
}

// Dynamic percentage calculation based on value and data quality
function calculateDynamicPercentages(marketValue, dataQuality) {
    let startingBidPercent, reservePercent;
    
    if (marketValue < 50) {
        // Low value items - wider gaps
        startingBidPercent = 0.10; // 10% below market
        reservePercent = 0.15;     // 15% above starting
    } else if (marketValue < 200) {
        // Mid value items - moderate gaps
        startingBidPercent = 0.08; // 8% below market
        reservePercent = 0.12;     // 12% above starting
    } else if (marketValue < 1000) {
        // High value items - closer gaps
        startingBidPercent = 0.06; // 6% below market
        reservePercent = 0.10;     // 10% above starting
    } else {
        // Premium items - tight gaps for achievable bidding
        startingBidPercent = 0.05; // 5% below market
        reservePercent = 0.08;     // 8% above starting
    }
    
    // Adjust based on data quality - tighter gaps with better data
    if (dataQuality === 'high') {
        startingBidPercent *= 0.9; // 10% tighter gaps
        reservePercent *= 0.9;
    } else if (dataQuality === 'medium') {
        startingBidPercent *= 0.95; // 5% tighter gaps
        reservePercent *= 0.95;
    }
    
    return { startingBidPercent, reservePercent };
}

// Main pricing restructuring function
function restructurePricing(aiResponse) {
    const { startingBid, reservePrice, buyNowPrice, historicSalesData } = aiResponse;
    
    // Parse market value from buy now price (use as anchor)
    const marketValue = parseFloat(buyNowPrice.replace(/[$,]/g, ''));
    
    // Assess data quality
    const dataQuality = assessDataQuality(historicSalesData);
    
    // Calculate dynamic percentages
    const { startingBidPercent, reservePercent } = calculateDynamicPercentages(marketValue, dataQuality);
    
    // Calculate new pricing structure
    const newStartingBid = marketValue * (1 - startingBidPercent);
    const newReservePrice = newStartingBid * (1 + reservePercent);
    const newBuyNowPrice = newStartingBid * 1.30; // Ebay compliance - 30% above starting bid
    
    // Ensure minimum values and Ebay compliance
    const minStartingBid = Math.max(newStartingBid, 1.00); // Minimum $1
    const minReservePrice = Math.max(newReservePrice, minStartingBid * 1.05); // 5% above starting
    const minBuyNowPrice = Math.max(newBuyNowPrice, minStartingBid * 1.30); // 30% above starting
    
    // Ensure Ebay compliance (30% minimum gap)
    const finalBuyNowPrice = Math.max(minBuyNowPrice, minStartingBid * 1.30);
    
    // Double-check Ebay compliance
    const ebayCompliantBuyNow = Math.max(finalBuyNowPrice, minStartingBid * 1.30);
    
    return {
        startingBid: `$${minStartingBid.toFixed(2)}`,
        reservePrice: `$${minReservePrice.toFixed(2)}`,
        buyNowPrice: `$${ebayCompliantBuyNow.toFixed(2)}`,
        pricingStrategy: 'restructured',
        dataQuality: dataQuality,
        originalPricing: { startingBid, reservePrice, buyNowPrice }
    };
}

// Generate tags from description as fallback
function generateTagsFromDescription(description, title) {
    const tags = [];
    
    // Extract key terms from title
    if (title) {
        const titleWords = title.toLowerCase()
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(word => word.length > 2);
        tags.push(...titleWords.slice(0, 5));
    }
    
    // Extract key terms from description
    const descriptionWords = description.toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(word => word.length > 3);
    
    // Common ecommerce keywords
    const ecommerceKeywords = [
        'premium', 'quality', 'professional', 'commercial', 'wholesale', 'retail',
        'supplement', 'vitamin', 'health', 'beauty', 'skincare', 'hair', 'nails',
        'gummies', 'natural', 'organic', 'gluten-free', 'vegan', 'dietary',
        'biotin', 'collagen', 'vitamin', 'antioxidant', 'nutrient', 'wellness'
    ];
    
    // Find matching keywords
    ecommerceKeywords.forEach(keyword => {
        if (descriptionWords.includes(keyword)) {
            tags.push(keyword);
        }
    });
    
    // Add category-based tags
    if (description.includes('gummies') || description.includes('supplement')) {
        tags.push('supplements', 'vitamins', 'health-products');
    }
    if (description.includes('beauty') || description.includes('hair') || description.includes('skin')) {
        tags.push('beauty', 'skincare', 'hair-care');
    }
    if (description.includes('natural') || description.includes('organic')) {
        tags.push('natural-products', 'organic');
    }
    
    // Remove duplicates and limit to 15 tags
    const uniqueTags = [...new Set(tags)].slice(0, 15);
    
    return uniqueTags.join(', ');
}

// Parse OpenAI response
function parseOpenAIResponse(response, businessType = 'auction') {
    const sections = {};
    
    if (businessType === 'ecommerce') {
        // Ecommerce patterns
        const patterns = {
            title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
            regularPrice: /🔹\s*\*\*Regular Price:\*\*\s*([^\n\r]+)/i,
            salePrice: /🔹\s*\*\*Sale Price:\*\*\s*([^\n\r]+)/i,
            wholesalePrice: /🔹\s*\*\*Wholesale Price:\*\*\s*([^\n\r]+)/i,
            historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
            productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
            productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
        };
        
        // Extract each section with fallback values
        sections.title = extractSection(response, patterns.title, 'Product Title');
        sections.regularPrice = extractSection(response, patterns.regularPrice, '$29.99');
        sections.salePrice = extractSection(response, patterns.salePrice, '$24.99');
        sections.wholesalePrice = extractSection(response, patterns.wholesalePrice, '$19.99');
        sections.historicSalesData = extractSection(response, patterns.historicSalesData, 'Ecommerce market research data will be included here.');
        sections.description = extractSection(response, patterns.productDescription, 'Product description will be generated here.');
        sections.tags = extractSection(response, patterns.productTags, 'product, item, listing');
        
        // Fallback: Generate tags from description if Product Tags section is missing
        if (sections.tags === 'product, item, listing' && sections.description) {
            console.log('Product Tags section not found, generating tags from description...');
            const generatedTags = generateTagsFromDescription(sections.description, sections.title);
            sections.tags = generatedTags;
        }
        
    } else if (businessType === 'autos') {
        // Automotive patterns
        const patterns = {
            title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
            marketValue: /🔹\s*\*\*Market Value:\*\*\s*([^\n\r]+)/i,
            askingPrice: /🔹\s*\*\*Asking Price:\*\*\s*([^\n\r]+)/i,
            tradeValue: /🔹\s*\*\*Trade Value:\*\*\s*([^\n\r]+)/i,
            historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
            productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
            productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
        };
        
        // Extract each section with fallback values
        sections.title = extractSection(response, patterns.title, 'Vehicle Title');
        sections.marketValue = extractSection(response, patterns.marketValue, '$15,000');
        sections.askingPrice = extractSection(response, patterns.askingPrice, '$18,500');
        sections.tradeValue = extractSection(response, patterns.tradeValue, '$12,000');
        sections.historicSalesData = extractSection(response, patterns.historicSalesData, 'Automotive market research data will be included here.');
        sections.description = extractSection(response, patterns.productDescription, 'Vehicle description will be generated here.');
        sections.tags = extractSection(response, patterns.productTags, 'vehicle, car, automotive');
        
    } else {
        // Default auction patterns
        const patterns = {
            title: /🔹\s*\*\*Title:\*\*\s*([^\n\r]+)/i,
            startingBid: /🔹\s*\*\*Starting Bid:\*\*\s*([^\n\r]+)/i,
            reservePrice: /🔹\s*\*\*Reserve Price:\*\*\s*([^\n\r]+)/i,
            buyNowPrice: /🔹\s*\*\*Buy Now Price:\*\*\s*([^\n\r]+)/i,
            historicSalesData: /🔹\s*\*\*Historic Sales Data:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Description|\s*🔹\s*\*\*Description|$)/i,
            productDescription: /🔹\s*\*\*Product Description:\*\*\s*([\s\S]*?)(?=🔹\s*\*\*Product Tags|\s*🔹\s*\*\*Tags|$)/i,
            productTags: /🔹\s*\*\*Product Tags[^:]*:\*\*\s*([\s\S]*?)(?=🔹|$)/i
        };
        
        // Extract each section with fallback values
        sections.title = extractSection(response, patterns.title, 'Product Title');
        sections.startingBid = extractSection(response, patterns.startingBid, '$10.00');
        sections.reservePrice = extractSection(response, patterns.reservePrice, '$15.00');
        sections.buyNowPrice = extractSection(response, patterns.buyNowPrice, '$25.00');
        sections.historicSalesData = extractSection(response, patterns.historicSalesData, 'Market research data will be included here.');
        sections.description = extractSection(response, patterns.productDescription, 'Product description will be generated here.');
        sections.tags = extractSection(response, patterns.productTags, 'product, item, listing');
        
        // Apply pricing restructuring for auction
        const restructuredPricing = restructurePricing(sections);
        
        // Update sections with restructured pricing
        sections.startingBid = restructuredPricing.startingBid;
        sections.reservePrice = restructuredPricing.reservePrice;
        sections.buyNowPrice = restructuredPricing.buyNowPrice;
        sections.pricingStrategy = restructuredPricing.pricingStrategy;
        sections.dataQuality = restructuredPricing.dataQuality;
    }
    
    return sections;
}

// Helper function to extract sections with better error handling
function extractSection(text, pattern, fallback) {
    try {
        const match = text.match(pattern);
        if (match && match[1]) {
            let extracted = match[1].trim();
            
            // Handle tags section specifically
            if (pattern.toString().includes('Product Tags')) {
                // Extract tags from the list format
                const tagMatches = extracted.match(/- ([^\n\r]+)/g);
                if (tagMatches) {
                    extracted = tagMatches.map(tag => tag.replace('- ', '')).join(', ');
                }
            } else {
                // Handle description formatting
                if (pattern.toString().includes('Product Description')) {
                    // Convert comma-separated format to proper markdown if needed
                    if (extracted.includes(', **') && !extracted.includes('##')) {
                        console.log('Converting comma-separated description to markdown...');
                        const sections = extracted.split(', **');
                        let markdownDescription = '';
                        
                        sections.forEach((section, index) => {
                            if (section.trim()) {
                                if (index === 0) {
                                    // First section - check if it has ** prefix
                                    if (section.includes('**')) {
                                        const cleanSection = section.replace(/^\*\*/, '').replace(/\*\*:/, '');
                                        markdownDescription += `## ${cleanSection}\n\n`;
                                    } else {
                                        // Regular text, add as paragraph
                                        markdownDescription += `${section}\n\n`;
                                    }
                                } else {
                                    // Remove ** and add proper heading
                                    const cleanSection = section.replace(/\*\*:/, '').replace(/\*\*$/, '');
                                    markdownDescription += `## ${cleanSection}\n\n`;
                                }
                            }
                        });
                        
                        extracted = markdownDescription;
                    }
                } else {
                    // Remove markdown formatting for other sections
                    extracted = extracted.replace(/\*\*/g, '');
                    
                    // Remove leading hyphens and clean up pricing
                    extracted = extracted.replace(/^-\s*/, ''); // Remove leading "- "
                    extracted = extracted.replace(/\s*\([^)]*\)/g, ''); // Remove parentheses content (percentages)
                    extracted = extracted.replace(/\s*-\s*[^$]*$/g, ''); // Remove trailing descriptions after dash
                }
            }
            
            return extracted;
        }
    } catch (error) {
        console.error('Error extracting section:', error);
    }
    
    // Fallback: try to extract description by finding the section manually
    if (pattern.toString().includes('Product Description')) {
        console.log('Attempting fallback extraction for description...');
        const descriptionStart = text.indexOf('🔹 **Product Description:**');
        const tagsStart = text.indexOf('🔹 **Product Tags:**');
        
        if (descriptionStart !== -1) {
            const start = descriptionStart + '🔹 **Product Description:**'.length;
            const end = tagsStart !== -1 ? tagsStart : text.length;
            let fallbackDescription = text.substring(start, end).trim();
            
            // Convert comma-separated format to proper markdown
            if (fallbackDescription.includes(', **') && !fallbackDescription.includes('##')) {
                console.log('Converting comma-separated format to markdown...');
                const sections = fallbackDescription.split(', **');
                let markdownDescription = '';
                
                sections.forEach((section, index) => {
                    if (section.trim()) {
                        if (index === 0) {
                            // First section might not have ** prefix
                            markdownDescription += `## ${section.trim()}\n\n`;
                        } else {
                            // Remove ** and add proper heading
                            const cleanSection = section.replace(/\*\*:/, '').replace(/\*\*$/, '');
                            markdownDescription += `## ${cleanSection}\n\n`;
                        }
                    }
                });
                
                fallbackDescription = markdownDescription;
            }
            
            if (fallbackDescription.length > 50) {
                console.log('Fallback description extracted and converted successfully');
                return fallbackDescription;
            }
        }
    }
    
    return fallback;
}

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Error:', error);
    
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'File too large. Maximum size is 20MB.' });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({ error: 'Too many files. Maximum is 10 files.' });
        }
    }
    
    // Handle multer file filter errors
    if (error.message && error.message.includes('Only image files')) {
        return res.status(400).json({ error: 'Invalid file type. Please upload images in PNG, JPEG, GIF, WebP, or HEIC format.' });
    }
    
    res.status(500).json({ 
        error: 'Something went wrong!',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Auviel Upload Tool server running on port ${PORT}`);
    console.log(`📁 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🔑 OpenAI API: ${process.env.OPENAI_API_KEY ? 'Configured' : 'Not configured'}`);
    if (process.env.OPENAI_API_KEY) {
        console.log(`🔑 API Key starts with: ${process.env.OPENAI_API_KEY.substring(0, 7)}...`);
    }
});
