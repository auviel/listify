// Global variables
let uploadedImages = [];
let openaiApiKey = '';

// DOM elements
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const imagePreview = document.getElementById('imagePreview');
const generateBtn = document.getElementById('generateBtn');
const resultsSection = document.getElementById('resultsSection');
const loadingState = document.getElementById('loadingState');
const resultsContent = document.getElementById('resultsContent');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeEventListeners();
    checkForApiKey();
});

// Initialize event listeners
function initializeEventListeners() {
    // File input change
    fileInput.addEventListener('change', handleFileSelect);
    
    // Drag and drop events
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);
    
    // Click to upload
    uploadArea.addEventListener('click', () => fileInput.click());
    
    // Generate button
    generateBtn.addEventListener('click', generateListing);
}

// Check for OpenAI API key
function checkForApiKey() {
    // Check for environment variable first (for production)
    const envKey = window.OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    
    if (envKey) {
        openaiApiKey = envKey;
        return;
    }
    
    // Fallback to localStorage (for development)
    const storedKey = localStorage.getItem('openai_api_key');
    if (!storedKey) {
        showToast('Please set your OpenAI API key. For production, use environment variables. For development, use: localStorage.setItem("openai_api_key", "your-api-key")', 'warning');
    } else {
        openaiApiKey = storedKey;
    }
}

// Handle file selection
function handleFileSelect(event) {
    const files = Array.from(event.target.files);
    processFiles(files);
}

// Handle drag over
function handleDragOver(event) {
    event.preventDefault();
    uploadArea.classList.add('dragover');
}

// Handle drag leave
function handleDragLeave(event) {
    event.preventDefault();
    uploadArea.classList.remove('dragover');
}

// Handle drop
function handleDrop(event) {
    event.preventDefault();
    uploadArea.classList.remove('dragover');
    
    const files = Array.from(event.dataTransfer.files);
    processFiles(files);
}

// Process uploaded files
function processFiles(files) {
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    
    if (imageFiles.length === 0) {
        showToast('Please select image files only', 'error');
        return;
    }
    
    imageFiles.forEach(file => {
        const maxImages = window.APP_CONFIG?.maxImages || 10;
        if (uploadedImages.length >= maxImages) {
            showToast(`Maximum ${maxImages} images allowed`, 'warning');
            return;
        }
        
        const reader = new FileReader();
        reader.onload = function(e) {
            const imageData = {
                file: file,
                dataUrl: e.target.result,
                id: Date.now() + Math.random()
            };
            
            uploadedImages.push(imageData);
            displayImagePreview(imageData);
            updateGenerateButton();
        };
        reader.readAsDataURL(file);
    });
}

// Display image preview
function displayImagePreview(imageData) {
    const previewItem = document.createElement('div');
    previewItem.className = 'preview-item';
    previewItem.dataset.id = imageData.id;
    
    previewItem.innerHTML = `
        <img src="${imageData.dataUrl}" alt="Product image">
        <button class="remove-btn" onclick="removeImage('${imageData.id}')">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    imagePreview.appendChild(previewItem);
}

// Remove image
function removeImage(imageId) {
    uploadedImages = uploadedImages.filter(img => img.id !== imageId);
    const previewItem = document.querySelector(`[data-id="${imageId}"]`);
    if (previewItem) {
        previewItem.remove();
    }
    updateGenerateButton();
}

// Update generate button state
function updateGenerateButton() {
    generateBtn.disabled = uploadedImages.length === 0;
}

// Generate listing
async function generateListing() {
    if (!openaiApiKey) {
        showToast('Please set your OpenAI API key first', 'error');
        return;
    }
    
    if (uploadedImages.length === 0) {
        showToast('Please upload at least one image', 'error');
        return;
    }
    
    // Show results section and loading state
    resultsSection.style.display = 'block';
    loadingState.style.display = 'block';
    resultsContent.style.display = 'none';
    
    // Scroll to results
    resultsSection.scrollIntoView({ behavior: 'smooth' });
    
    try {
        // Convert images to base64
        const imagePromises = uploadedImages.map(img => convertImageToBase64(img.file));
        const base64Images = await Promise.all(imagePromises);
        
        // Prepare the prompt
        const prompt = `You are a product listing expert with deep knowledge of SEO, Etsy/eBay/Amazon best practices, and digital marketplaces.

I will send you product images (or product details), and your job is to generate an optimized product listing based on visual and contextual understanding.

For each product, return the following — fully SEO-optimized and meeting platform standards:

---

🔹 Title:
- Focus keyword at the start
- Power word
- Positive/negative sentiment
- Number if relevant
- Max 60 characters

🔹 Meta Description (max 155 characters):
- Summarizes the product with key appeal points
- Includes focus keyword

🔹 Focus Keyword:
- 3–5 words that represent buyer intent

🔹 Starting Bid:
- Based on visual quality, niche, and demand
- Positioned to attract attention

🔹 Reserve Price:
- Minimum acceptable sale value

🔹 Buy Now Price:
- Reasonable upper market price

🔹 Product Description (600+ words):
- Must include H2 headings
- Use focus keyword in headings and early paragraphs
- Keyword density > 1%
- Use short paragraphs, lists, and callouts
- Write in a confident, helpful tone
- Use markdown-compatible formatting
- Include 5–7 bullet features
- Include symbolic/cultural value if applicable

🔹 Product Tags (15 max):
- Short and long-tail keywords
- Match search intent, collector terms, aesthetic/décor style

🔹 Image Alt Text:
- Accurately describe the image with the focus keyword

---

Now, analyze this product image and generate the full listing using the format above.`;

        // Call OpenAI API
        const response = await callOpenAI(prompt, base64Images);
        
        // Parse and display results
        displayResults(response);
        
    } catch (error) {
        console.error('Error generating listing:', error);
        showToast('Error generating listing. Please try again.', 'error');
        loadingState.style.display = 'none';
    }
}

// Convert image to base64
function convertImageToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

// Call OpenAI API
async function callOpenAI(prompt, images) {
    const messages = [
        {
            role: "user",
            content: [
                {
                    type: "text",
                    text: prompt
                },
                ...images.map(base64 => ({
                    type: "image_url",
                    image_url: {
                        url: `data:image/jpeg;base64,${base64}`
                    }
                }))
            ]
        }
    ];

    const apiBaseUrl = window.API_BASE_URL || 'https://api.openai.com/v1';
    const model = window.APP_CONFIG?.openaiModel || 'gpt-4-vision-preview';
    const maxTokens = window.APP_CONFIG?.maxTokens || 2000;
    const temperature = window.APP_CONFIG?.temperature || 0.7;
    
    const response = await fetch(`${apiBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${openaiApiKey}`
        },
        body: JSON.stringify({
            model: model,
            messages: messages,
            max_tokens: maxTokens,
            temperature: temperature
        })
    });

    if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

// Display results
function displayResults(openaiResponse) {
    // Hide loading state
    loadingState.style.display = 'none';
    resultsContent.style.display = 'block';
    
    // Parse the response and extract sections
    const sections = parseOpenAIResponse(openaiResponse);
    
    // Populate the UI
    populateResults(sections);
}

// Parse OpenAI response
function parseOpenAIResponse(response) {
    const sections = {};
    
    // Extract title
    const titleMatch = response.match(/🔹 Title:\s*([^\n]+)/i);
    sections.title = titleMatch ? titleMatch[1].trim() : 'Product Title';
    
    // Extract meta description
    const metaMatch = response.match(/🔹 Meta Description[^:]*:\s*([^\n]+)/i);
    sections.metaDescription = metaMatch ? metaMatch[1].trim() : 'Product description for SEO';
    
    // Extract focus keyword
    const keywordMatch = response.match(/🔹 Focus Keyword[^:]*:\s*([^\n]+)/i);
    sections.focusKeyword = keywordMatch ? keywordMatch[1].trim() : 'product keyword';
    
    // Extract pricing
    const startingBidMatch = response.match(/🔹 Starting Bid[^:]*:\s*([^\n]+)/i);
    sections.startingBid = startingBidMatch ? startingBidMatch[1].trim() : '$10.00';
    
    const reserveMatch = response.match(/🔹 Reserve Price[^:]*:\s*([^\n]+)/i);
    sections.reservePrice = reserveMatch ? reserveMatch[1].trim() : '$15.00';
    
    const buyNowMatch = response.match(/🔹 Buy Now Price[^:]*:\s*([^\n]+)/i);
    sections.buyNowPrice = buyNowMatch ? buyNowMatch[1].trim() : '$25.00';
    
    // Extract description
    const descMatch = response.match(/🔹 Product Description[^:]*:\s*([\s\S]*?)(?=🔹|$)/i);
    sections.description = descMatch ? descMatch[1].trim() : 'Product description will be generated here.';
    
    // Extract tags
    const tagsMatch = response.match(/🔹 Product Tags[^:]*:\s*([^\n]+)/i);
    sections.tags = tagsMatch ? tagsMatch[1].trim() : 'product, item, listing';
    
    // Extract alt text
    const altMatch = response.match(/🔹 Image Alt Text[^:]*:\s*([^\n]+)/i);
    sections.altText = altMatch ? altMatch[1].trim() : 'Product image';
    
    return sections;
}

// Populate results in UI
function populateResults(sections) {
    // Title
    document.getElementById('titleContent').textContent = sections.title;
    
    // Meta description
    document.getElementById('metaDescriptionContent').textContent = sections.metaDescription;
    
    // Focus keyword
    document.getElementById('focusKeywordContent').textContent = sections.focusKeyword;
    
    // Pricing
    document.getElementById('startingBidContent').textContent = sections.startingBid;
    document.getElementById('reservePriceContent').textContent = sections.reservePrice;
    document.getElementById('buyNowPriceContent').textContent = sections.buyNowPrice;
    
    // Description
    const descriptionElement = document.getElementById('descriptionContent');
    descriptionElement.textContent = sections.description;
    descriptionElement.setAttribute('data-full-text', sections.description);
    
    // Tags
    const tagsContainer = document.getElementById('tagsContent');
    tagsContainer.innerHTML = '';
    const tags = sections.tags.split(',').map(tag => tag.trim());
    tags.forEach(tag => {
        const tagElement = document.createElement('span');
        tagElement.className = 'tag';
        tagElement.textContent = tag;
        tagsContainer.appendChild(tagElement);
    });
    
    // Alt text
    document.getElementById('altTextContent').textContent = sections.altText;
}

// Copy to clipboard
async function copyToClipboard(elementId, type) {
    const element = document.getElementById(elementId);
    let textToCopy = '';
    
    if (type === 'tags') {
        // For tags, copy all tag text
        const tags = element.querySelectorAll('.tag');
        textToCopy = Array.from(tags).map(tag => tag.textContent).join(', ');
    } else if (type === 'description') {
        // For description, always copy the full text regardless of expansion state
        textToCopy = element.getAttribute('data-full-text') || element.textContent;
    } else {
        textToCopy = element.textContent;
    }
    
    try {
        await navigator.clipboard.writeText(textToCopy);
        showToast(`${type.charAt(0).toUpperCase() + type.slice(1)} copied to clipboard!`, 'success');
    } catch (err) {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = textToCopy;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        showToast(`${type.charAt(0).toUpperCase() + type.slice(1)} copied to clipboard!`, 'success');
    }
}

// Show toast notification
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Add CSS for toast types
const style = document.createElement('style');
style.textContent = `
    .toast.success {
        background: rgba(34, 197, 94, 0.2);
        border-color: rgba(34, 197, 94, 0.3);
    }
    .toast.error {
        background: rgba(239, 68, 68, 0.2);
        border-color: rgba(239, 68, 68, 0.3);
    }
    .toast.warning {
        background: rgba(245, 158, 11, 0.2);
        border-color: rgba(245, 158, 11, 0.3);
    }
`;
document.head.appendChild(style);
