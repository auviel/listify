// Global variables
let uploadedImages = [];
let progressInterval = null;
let currentTab = 'auction';
let currentCurrency = 'CAD';

// Processing modules
let auctionProcessor;
let ecommerceProcessor;
let autosProcessor;

// Currency conversion rates (will be updated with live rates)
let currencyRates = {
    CAD: 1.0,
    NGN: 550.0 // Fallback rate
};

// API configuration
const EXCHANGE_API_URL = 'https://api.exchangerate-api.com/v4/latest/CAD';
let ratesLoaded = false;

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
    initializeProcessors();
    initializeEventListeners();
    initializeTheme();
    loadLiveRates();
    
    // Refresh rates every 30 minutes
    setInterval(loadLiveRates, 30 * 60 * 1000);
});

// Initialize processing modules
function initializeProcessors() {
    auctionProcessor = new AuctionProcessor();
    ecommerceProcessor = new EcommerceProcessor();
    autosProcessor = new AutosProcessor();
    console.log('Processing modules initialized');
}

// Initialize event listeners
function initializeEventListeners() {
    console.log('Initializing event listeners...');
    console.log('File input element:', fileInput);
    
    // File input change
    if (fileInput) {
        console.log('Adding change event listener to file input');
        fileInput.addEventListener('change', handleFileSelect);
    } else {
        console.error('File input element not found!');
    }
    
    // Drag and drop events
    if (uploadArea) {
        uploadArea.addEventListener('dragover', handleDragOver);
        uploadArea.addEventListener('dragleave', handleDragLeave);
        uploadArea.addEventListener('drop', handleDrop);
    }
    
    // Paste functionality
    document.addEventListener('paste', handlePaste);
    
    // Generate button
    if (generateBtn) {
        generateBtn.addEventListener('click', generateListing);
    }
    
    // Theme toggle
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
    }
    
    // Currency selector
    const currencySelect = document.getElementById('currencySelect');
    if (currencySelect) {
        currencySelect.addEventListener('change', handleCurrencyChange);
        // Add refresh rates on double-click
        currencySelect.addEventListener('dblclick', refreshRates);
    }
    
    // Rate status indicator
    const rateStatus = document.getElementById('rateStatus');
    if (rateStatus) {
        rateStatus.addEventListener('click', refreshRates);
    }
}

// Handle upload click
function handleUploadClick(event) {
    // Prevent event bubbling if clicking on the button
    if (event.target.closest('.modern-upload-btn') || event.target.closest('.upload-btn')) {
        event.stopPropagation();
    }
    
    // Show visual feedback
    if (uploadArea) {
        uploadArea.classList.add('clicking');
    }
    
    // Trigger file input
    if (fileInput) {
        fileInput.click();
    } else {
        console.error('File input element not found');
        showToast('Upload functionality not available', 'error');
    }
    
    // Remove visual feedback after a short delay
    setTimeout(() => {
        if (uploadArea) {
            uploadArea.classList.remove('clicking');
        }
    }, 200);
}

// Handle file selection
function handleFileSelect(event) {
    console.log('File selection triggered', event.target.files);
    const files = Array.from(event.target.files);
    console.log('Selected files:', files);
    if (files.length > 0) {
        console.log('Processing files...');
        processFiles(files);
    } else {
        console.log('No files selected');
    }
}



// Handle paste events
function handlePaste(event) {
    const items = Array.from(event.clipboardData.items);
    const imageItems = items.filter(item => item.type.startsWith('image/'));
    
    if (imageItems.length > 0) {
        event.preventDefault();
        
        // Show paste feedback
        uploadArea.classList.add('paste-active');
        
        imageItems.forEach(item => {
            const file = item.getAsFile();
            if (file) {
                processFiles([file]);
            }
        });
        
        showToast('Image pasted successfully!', 'success');
        
        // Remove paste feedback after a short delay
        setTimeout(() => {
            uploadArea.classList.remove('paste-active');
        }, 1000);
    }
}

// Handle drag over
function handleDragOver(event) {
    event.preventDefault();
    if (uploadArea) {
        uploadArea.classList.add('dragover');
    }
}

// Handle drag leave
function handleDragLeave(event) {
    event.preventDefault();
    if (uploadArea) {
        uploadArea.classList.remove('dragover');
    }
}

// Handle drop
function handleDrop(event) {
    event.preventDefault();
    if (uploadArea) {
        uploadArea.classList.remove('dragover');
    }
    
    const files = Array.from(event.dataTransfer.files);
    processFiles(files);
}

// Process uploaded files
async function processFiles(files) {
    console.log('processFiles called with:', files);
    const imageFiles = files.filter(file => 
        file.type.startsWith('image/') || 
        file.name.toLowerCase().endsWith('.heic') || 
        file.name.toLowerCase().endsWith('.heif')
    );
    
    console.log('Filtered image files:', imageFiles);
    
    if (imageFiles.length === 0) {
        console.log('No valid image files found');
        showToast('Please select image files only', 'error');
        return;
    }
    
    for (const file of imageFiles) {
        const maxImages = window.APP_CONFIG?.maxImages || 10;
        if (uploadedImages.length >= maxImages) {
            showToast(`Maximum ${maxImages} images allowed`, 'warning');
            return;
        }
        
        try {
            let processedFile = file;
            
            // Debug file information
            console.log('Processing file:', {
                name: file.name,
                type: file.type,
                size: file.size
            });
            
            // Check if file is HEIC/HEIF and convert it
            if (file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
                console.log('HEIC file detected, attempting conversion...');
                // Double-check file type to avoid processing non-HEIC files
                if (file.type === 'image/heic' || file.type === 'image/heif' || 
                    file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
                    showToast('Converting HEIC image...', 'info');
                    try {
                        processedFile = await convertHeicToJpeg(file);
                        showToast('HEIC conversion completed!', 'success');
                    } catch (conversionError) {
                        console.error('HEIC conversion failed:', conversionError);
                        showToast('HEIC conversion failed. Using original file.', 'warning');
                        processedFile = file; // Use original file if conversion fails
                    }
                }
            } else {
                console.log('Non-HEIC file, processing normally...');
            }
            
            const reader = new FileReader();
            reader.onload = function(e) {
                const imageData = {
                    file: processedFile,
                    dataUrl: e.target.result,
                    id: Date.now() + Math.random(),
                    originalName: file.name
                };
                
                uploadedImages.push(imageData);
                console.log('Added image to uploadedImages array. Total images:', uploadedImages.length);
                displayImagePreview(imageData);
                updateGenerateButton();
            };
            reader.readAsDataURL(processedFile);
            
        } catch (error) {
            console.error('Error processing file:', error);
            showToast(`Error processing ${file.name}: ${error.message}`, 'error');
        }
    }
}

// Display image preview
function displayImagePreview(imageData) {
    console.log('Displaying image preview for:', imageData);
    if (!imagePreview) {
        console.error('Image preview element not found!');
        return;
    }
    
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
    
    // Show the image preview section when first image is added
    const imagePreviewSection = document.getElementById('imagePreviewSection');
    if (imagePreviewSection) {
        imagePreviewSection.style.display = 'block';
    }
}

// Remove image
function removeImage(imageId) {
    uploadedImages = uploadedImages.filter(img => img.id !== imageId);
    const previewItem = document.querySelector(`[data-id="${imageId}"]`);
    if (previewItem) {
        previewItem.remove();
    }
    
    // Hide the image preview section if no images remain
    if (uploadedImages.length === 0) {
        const imagePreviewSection = document.getElementById('imagePreviewSection');
        if (imagePreviewSection) {
            imagePreviewSection.style.display = 'none';
        }
    }
    
    updateGenerateButton();
}

// Update generate button state
function updateGenerateButton() {
    console.log('Updating generate button. Uploaded images:', uploadedImages.length);
    if (generateBtn) {
        const wasDisabled = generateBtn.disabled;
        generateBtn.disabled = uploadedImages.length === 0;
        console.log('Generate button disabled:', generateBtn.disabled, 'was disabled:', wasDisabled);
        console.log('Generate button element:', generateBtn);
        console.log('Generate button classes:', generateBtn.className);
    } else {
        console.error('Generate button element not found!');
    }
}

// Generate listing with retry mechanism
async function generateListing(retryCount = 0) {
    console.log('generateListing called with:', { uploadedImages: uploadedImages.length, currentTab, retryCount });
    
    if (uploadedImages.length === 0) {
        showToast('Please upload at least one image', 'error');
        return;
    }
    
    // Prevent multiple simultaneous requests
    if (generateBtn && generateBtn.disabled) {
        console.log('Generate button already processing, ignoring click');
        return;
    }
    
    const maxRetries = 2;
    const retryDelay = 2000; // 2 seconds
    
    // Show loading modal
    const loadingModal = document.getElementById('loadingModal');
    if (loadingModal) {
        loadingModal.style.display = 'flex';
        // Prevent body scroll when modal is open
        document.body.style.overflow = 'hidden';
        
        // Update loading message for better UX
        const loadingText = loadingModal.querySelector('p');
        if (loadingText) {
            const imageCount = uploadedImages.length;
            const imageText = imageCount === 1 ? 'image' : 'images';
            const retryText = retryCount > 0 ? ` (retry ${retryCount}/${maxRetries})` : '';
            loadingText.textContent = `Analyzing your ${imageCount} product ${imageText}...${retryText}`;
        }
        
        // Start progress indicator
        startProgressIndicator();
    } else {
        console.error('Loading modal not found!');
    }
    
    try {
        // Create FormData for file upload
        const formData = new FormData();
        uploadedImages.forEach((imageData, index) => {
            formData.append('images', imageData.file);
        });
        
        // Add current tab information to the request
        formData.append('businessType', currentTab);
        
        // Get processor-specific AI prompt
        let aiPrompt = '';
        if (currentTab === 'auction') {
            aiPrompt = auctionProcessor.buildAIPrompt ? auctionProcessor.buildAIPrompt({}) : 'Generate auction listing content';
        } else if (currentTab === 'ecommerce') {
            aiPrompt = ecommerceProcessor.buildAIPrompt ? ecommerceProcessor.buildAIPrompt({}) : 'Generate ecommerce listing content';
        } else if (currentTab === 'autos') {
            aiPrompt = autosProcessor.buildAIPrompt ? autosProcessor.buildAIPrompt({}) : 'Generate automotive listing content';
        }
        
        if (aiPrompt) {
            formData.append('aiPrompt', aiPrompt);
        }
        
        // Call backend API with timeout handling
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 180000); // 3 minutes timeout
        
        const response = await fetch('/api/generate', {
            method: 'POST',
            body: formData,
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
            let errorData;
            try {
                errorData = await response.json();
            } catch (parseError) {
                // Handle non-JSON responses (like 413 Content Too Large)
                const textResponse = await response.text();
                if (response.status === 413) {
                    throw new Error('Image too large. Please try with a smaller image or compress it before uploading.');
                } else {
                    throw new Error(`Server error (${response.status}): ${textResponse || 'Unknown error'}`);
                }
            }
            throw new Error(errorData.error || 'Failed to generate listing');
        }
        
        const result = await response.json();
        
        if (result.success) {
            // Check if we got meaningful content (not just fallback values)
            const hasValidContent = result.data && 
                result.data.title !== 'Product Title' &&
                result.data.description !== 'Product description will be generated here.';
            
            if (hasValidContent) {
                // Display results
                displayResults(result.data);
            } else {
                // Show error for invalid/unreadable images
                throw new Error('Unable to analyze the uploaded images. Please try uploading clearer, higher quality photos.');
            }
        } else {
            throw new Error('Failed to generate listing');
        }
        
    } catch (error) {
        console.error('Error generating listing:', error);
        
        // Stop progress indicator
        stopProgressIndicator();
        
        // Hide loading modal and restore body scroll
        const loadingModal = document.getElementById('loadingModal');
        if (loadingModal) {
            loadingModal.style.display = 'none';
            document.body.style.overflow = 'auto';
        }
        
        // Re-enable generate button
        if (generateBtn) {
            generateBtn.disabled = false;
        }
        
        // Handle different types of errors
        let errorMessage = 'Error generating listing. Please try again.';
        let shouldRetry = false;
        
        if (error.name === 'AbortError') {
            errorMessage = 'Request timeout. The analysis is taking too long. Please try with fewer or smaller images.';
        } else if (error.message.includes('timeout')) {
            errorMessage = 'Request timeout. Please try with smaller images or fewer images.';
            shouldRetry = retryCount < maxRetries;
        } else if (error.message.includes('quota')) {
            errorMessage = 'API quota exceeded. Please try again later.';
        } else if (error.message.includes('rate limit')) {
            errorMessage = 'Too many requests. Please wait a moment before trying again.';
            shouldRetry = retryCount < maxRetries;
        } else if (error.message) {
            errorMessage = error.message;
            shouldRetry = retryCount < maxRetries;
        }
        
        // Retry logic
        if (shouldRetry) {
            console.log(`Retrying request (attempt ${retryCount + 1}/${maxRetries + 1})...`);
            showToast(`Retrying... (attempt ${retryCount + 1}/${maxRetries + 1})`, 'info');
            
            setTimeout(() => {
                generateListing(retryCount + 1);
            }, retryDelay);
            return;
        }
        
        // Show error state
        showErrorState(errorMessage);
    }
}

// Display results
function displayResults(sections) {
    // Stop progress indicator
    stopProgressIndicator();
    
    // Hide loading modal and restore body scroll
    const loadingModal = document.getElementById('loadingModal');
    if (loadingModal) {
        loadingModal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
    
    // Show results section and content
    if (resultsSection) {
        resultsSection.style.display = 'block';
    }
    if (resultsContent) {
        resultsContent.style.display = 'block';
    }
    
    // Populate the UI
    populateResults(sections);
}

// Populate results in UI
function populateResults(sections) {
    // Title
    const titleElement = document.getElementById('titleContent');
    if (titleElement) {
        titleElement.textContent = sections.title || 'Product Title';
    }
    
    // Pricing - use appropriate processor
    console.log('Current tab:', currentTab);
    console.log('Sections received:', sections);
    
    try {
        if (currentTab === 'auction') {
            console.log('Using auction processor');
            auctionProcessor.populateResults(sections);
        } else if (currentTab === 'ecommerce') {
            console.log('Using ecommerce processor');
            ecommerceProcessor.populateResults(sections);
        } else if (currentTab === 'autos') {
            console.log('Using autos processor');
            autosProcessor.populateResults(sections);
        }
    } catch (error) {
        console.error('Error in processor populateResults:', error);
        // Fallback to basic display
        console.log('Falling back to basic display');
    }
    
    // Historic Sales Data
    const historicSalesDataElement = document.getElementById('historicSalesDataContent');
    if (historicSalesDataElement) {
        let historicData = sections.historicSalesData || 'Market research data will be included here.';
        
        // Format the historic data for better display
        historicData = historicData
            .replace(/\n\n/g, '<br><br>')
            .replace(/\n/g, '<br>');
        
        historicSalesDataElement.innerHTML = historicData;
        historicSalesDataElement.setAttribute('data-full-text', sections.historicSalesData || 'Market research data will be included here.');
    }
    

    // Description
    const descriptionElement = document.getElementById('descriptionContent');
    if (descriptionElement) {
        let description = sections.description || 'Product description will be generated here.';
        
        // Clean up hyphens in bullet points
        description = description.replace(/^- /gm, '• '); // Replace "- " with "• " at start of lines
        
        // Convert markdown headers to HTML for better display (using auction-style formatting)
        description = description
            .replace(/^## (.*$)/gim, '<h2>$1</h2>')
            .replace(/^### (.*$)/gim, '<h3>$1</h3>')
            .replace(/^#### (.*$)/gim, '<h4>$1</h4>')
            .replace(/\n\n/g, '<br><br>')
            .replace(/\n/g, '<br>');
        
        descriptionElement.innerHTML = description;
        descriptionElement.setAttribute('data-full-text', sections.description || 'Product description will be generated here.');
    }
    
    // Tags
    const tagsContainer = document.getElementById('tagsContent');
    if (tagsContainer) {
        tagsContainer.innerHTML = '';
        let tagsText = sections.tags || 'product, item, listing';
        
        // Clean up the tags text - remove any markdown formatting
        tagsText = tagsText.replace(/\*\*/g, '').replace(/\*/g, '').trim();
        
        // Handle different tag formats
        let tags = [];
        if (tagsText.includes(',')) {
            // Comma-separated tags
            tags = tagsText.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);
        } else if (tagsText.includes('\n')) {
            // Newline-separated tags
            tags = tagsText.split('\n').map(tag => tag.trim()).filter(tag => tag.length > 0);
        } else if (tagsText.includes('•')) {
            // Bullet point separated tags
            tags = tagsText.split('•').map(tag => tag.trim()).filter(tag => tag.length > 0);
        } else {
            // Single tag or space-separated
            tags = tagsText.split(/\s+/).filter(tag => tag.length > 0);
        }
        
        // Remove any empty tags and limit to reasonable number
        tags = tags.filter(tag => tag.length > 0).slice(0, 20);
        
        // If no valid tags found, use defaults
        if (tags.length === 0) {
            tags = ['product', 'item', 'listing'];
        }
        
        tags.forEach(tag => {
            const tagElement = document.createElement('span');
            tagElement.className = 'tag';
            tagElement.textContent = tag;
            tagsContainer.appendChild(tagElement);
        });
    }
    
    // Update results image preview
    const resultsImagePreview = document.getElementById('resultsImagePreview');
    if (resultsImagePreview && uploadedImages.length > 0) {
        const firstImage = uploadedImages[0];
        resultsImagePreview.innerHTML = `<img src="${firstImage.dataUrl}" alt="Product preview" style="width: 100%; height: 100%; object-fit: cover;">`;
    }
    
    // Hide upload section and show results
    document.querySelector('.upload-section').style.display = 'none';
    document.getElementById('resultsSection').style.display = 'block';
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
        // Get the original full text from a data attribute or the element's full content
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

// HEIC to JPEG conversion
async function convertHeicToJpeg(heicFile) {
    try {
        // Validate that this is actually a HEIC file
        if (!heicFile.name.toLowerCase().endsWith('.heic') && 
            !heicFile.name.toLowerCase().endsWith('.heif') &&
            heicFile.type !== 'image/heic' && 
            heicFile.type !== 'image/heif') {
            throw new Error('File is not a HEIC/HEIF format');
        }
        
        // Convert HEIC to JPEG blob using heic2any library
        const convertedBlob = await heic2any({
            blob: heicFile,
            toType: 'image/jpeg',
            quality: 0.8 // Reduced quality for smaller file size
        });
        
        // Create a new File object from the converted blob
        const convertedFile = new File(
            [convertedBlob], 
            heicFile.name.replace(/\.heic?$/i, '.jpg'),
            { type: 'image/jpeg' }
        );
        
        return convertedFile;
    } catch (error) {
        console.error('HEIC conversion error:', error);
        throw new Error('Failed to convert HEIC image. Please try a different format.');
    }
}

// Show error state
function showErrorState(message) {
    // Hide loading and results, show error
    const loadingState = document.getElementById('loadingState');
    const resultsContent = document.getElementById('resultsContent');
    const errorState = document.getElementById('errorState');
    const errorMessage = document.getElementById('errorMessage');
    const resultsSection = document.getElementById('resultsSection');
    
    if (loadingState) loadingState.style.display = 'none';
    if (resultsContent) resultsContent.style.display = 'none';
    if (errorState) errorState.style.display = 'flex';
    if (errorMessage) errorMessage.textContent = message;
    if (resultsSection) resultsSection.style.display = 'block';
}

// Retry upload - clear images and go back to upload
function retryUpload() {
    // Clear uploaded images
    uploadedImages = [];
    
    // Clear image preview
    const imagePreview = document.getElementById('imagePreview');
    if (imagePreview) {
        imagePreview.innerHTML = '';
    }
    
    // Hide image preview section
    const imagePreviewSection = document.getElementById('imagePreviewSection');
    if (imagePreviewSection) {
        imagePreviewSection.style.display = 'none';
    }
    
    // Reset file input
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
        fileInput.value = '';
    }
    
    // Update generate button
    updateGenerateButton();
    
    // Hide error and results, show upload section
    document.getElementById('errorState').style.display = 'none';
    document.getElementById('resultsSection').style.display = 'none';
    document.querySelector('.upload-section').style.display = 'block';
    
    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
    
    // Show success message
    showToast('Ready to try again! Upload clearer images for better results.', 'success');
}

// Toggle description expand/collapse
function toggleDescription() {
    const descriptionBox = document.getElementById('descriptionContent');
    const expandBtn = document.getElementById('expandBtn');
    
    if (descriptionBox.classList.contains('expanded')) {
        // Collapse
        descriptionBox.classList.remove('expanded');
        expandBtn.classList.remove('expanded');
        expandBtn.innerHTML = '<i class="fas fa-chevron-down"></i> Show More';
        
        // Scroll back to top of description box
        descriptionBox.scrollTop = 0;
    } else {
        // Expand
        descriptionBox.classList.add('expanded');
        expandBtn.classList.add('expanded');
        expandBtn.innerHTML = '<i class="fas fa-chevron-up"></i> Show Less';
    }
}

// Scroll indicator functionality removed for simplicity

// Show image tips
function showImageTips() {
    const tips = [
        '📸 Use good lighting - natural light works best',
        '🔍 Ensure the product is clearly visible and in focus',
        '📱 Take photos from multiple angles',
        '🎯 Make sure the product fills most of the frame',
        '✨ Avoid blurry or low-resolution images',
        '🌅 Use a clean, uncluttered background'
    ];
    
    const tipsText = tips.join('\n\n');
    showToast('Image Tips:\n' + tipsText, 'info');
    
    // For better UX, show a more detailed modal or expand the tips
    setTimeout(() => {
        alert('📸 Image Tips for Better Results:\n\n' + tips.join('\n\n'));
    }, 1000);
}

// Create new listing - reset everything
function createNewListing() {
    // Clear uploaded images
    uploadedImages = [];
    
    // Clear image preview
    const imagePreview = document.getElementById('imagePreview');
    if (imagePreview) {
        imagePreview.innerHTML = '';
    }
    
    // Reset file input
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
        fileInput.value = '';
    }
    
    // Update generate button
    updateGenerateButton();
    
    // Show upload section and hide results
    document.querySelector('.upload-section').style.display = 'block';
    document.getElementById('resultsSection').style.display = 'none';
    
    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
    
    // Show success message
    showToast('Ready to create a new listing!', 'success');
}

// Theme management
function initializeTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    
    // Show theme change notification
    showToast(`Switched to ${newTheme} mode`, 'success');
}

// Progress indicator functions
function startProgressIndicator() {
    const progressBar = document.querySelector('.progress-fill');
    if (!progressBar) return;
    
    let progress = 0;
    progressInterval = setInterval(() => {
        progress += Math.random() * 10; // Random progress increment
        if (progress > 90) progress = 90; // Don't complete until actual completion
        progressBar.style.width = `${progress}%`;
    }, 500);
}

function stopProgressIndicator() {
    if (progressInterval) {
        clearInterval(progressInterval);
        progressInterval = null;
    }
    
    const progressBar = document.querySelector('.progress-fill');
    if (progressBar) {
        progressBar.style.width = '100%';
        setTimeout(() => {
            progressBar.style.width = '0%';
        }, 1000);
    }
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

// Toggle function for historic sales data
function toggleHistoricData() {
    const content = document.getElementById('historicDataContent');
    const toggleIcon = document.getElementById('historicDataToggle');
    
    if (content.style.display === 'none') {
        content.style.display = 'block';
        toggleIcon.classList.remove('fa-chevron-down');
        toggleIcon.classList.add('fa-chevron-up');
    } else {
        content.style.display = 'none';
        toggleIcon.classList.remove('fa-chevron-up');
        toggleIcon.classList.add('fa-chevron-down');
    }
}

// Tab switching functionality
function switchTab(tab) {
    currentTab = tab;
    
    // Update tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
    
    // Update UI based on tab
    updateUIForTab(tab);
}

// Update UI elements based on current tab
function updateUIForTab(tab) {
    const uploadTitle = document.getElementById('uploadTitle');
    const uploadSubtitle = document.getElementById('uploadSubtitle');
    
    if (tab === 'ecommerce') {
        // Update upload section text for ecommerce
        if (uploadTitle) uploadTitle.textContent = 'Upload Product Images';
        if (uploadSubtitle) uploadSubtitle.textContent = 'Upload your product photos to generate optimized ecommerce listings with competitive pricing and compelling descriptions.';
        
        // Update pricing section for ecommerce
        ecommerceProcessor.updateUI();
        
        // Clear any existing results if switching tabs
        if (uploadedImages.length === 0) {
            hideResults();
        }
    } else if (tab === 'auction') {
        // Update upload section text for auction
        if (uploadTitle) uploadTitle.textContent = 'Upload Product Images';
        if (uploadSubtitle) uploadSubtitle.textContent = 'Drag and drop product photos to get started. We support JPG, PNG, and HEIC. Your uploads are private and secure.';
        
        // Update pricing section for auction
        auctionProcessor.updateUI();
        
        // Clear any existing results if switching tabs
        if (uploadedImages.length === 0) {
            hideResults();
        }
    } else if (tab === 'autos') {
        // Show coming soon message for autos
        showToast('Autos functionality coming soon!', 'info');
        
        // Update upload section text for autos (future)
        if (uploadTitle) uploadTitle.textContent = 'Upload Vehicle Images';
        if (uploadSubtitle) uploadSubtitle.textContent = 'Upload vehicle photos to generate automotive listings with market valuations and detailed specifications.';
        
        // Update pricing section for autos
        autosProcessor.updateUI();
        
        // Clear any existing results if switching tabs
        if (uploadedImages.length === 0) {
            hideResults();
        }
    }
}

// Legacy pricing functions removed - now handled by processors

// Hide results section
function hideResults() {
    if (resultsSection) {
        resultsSection.style.display = 'none';
    }
    if (resultsContent) {
        resultsContent.style.display = 'none';
    }
    // Show upload section
    const uploadSection = document.querySelector('.upload-section');
    if (uploadSection) {
        uploadSection.style.display = 'block';
    }
}

// Live rate loading functions
async function loadLiveRates() {
    try {
        console.log('Loading live currency rates...');
        updateCurrencySelectorLoading(true);
        
        const response = await fetch(EXCHANGE_API_URL);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.rates && data.rates.NGN) {
            currencyRates.NGN = data.rates.NGN;
            ratesLoaded = true;
            console.log('Live rates loaded successfully:', currencyRates);
            showToast('Live currency rates updated', 'success');
        } else {
            throw new Error('Invalid API response');
        }
    } catch (error) {
        console.warn('Failed to load live rates, using fallback rates:', error);
        ratesLoaded = false;
        showToast('Using offline rates (check internet connection)', 'warning');
    } finally {
        updateCurrencySelectorLoading(false);
    }
}

async function refreshRates() {
    console.log('Refreshing currency rates...');
    showToast('Refreshing rates...', 'info');
    await loadLiveRates();
}

function updateCurrencySelectorLoading(loading) {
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
        } else if (ratesLoaded) {
            rateStatus.classList.add('success');
            rateIcon.className = 'fas fa-check';
        } else {
            rateStatus.classList.add('error');
            rateIcon.className = 'fas fa-exclamation-triangle';
        }
    }
}

// Currency conversion functions
function handleCurrencyChange(event) {
    currentCurrency = event.target.value;
    updateCurrencyDisplay();
}

function convertPrice(price, fromCurrency = 'CAD', toCurrency = currentCurrency) {
    if (fromCurrency === toCurrency) return price;
    
    // Convert to CAD first if needed
    let cadPrice = price;
    if (fromCurrency !== 'CAD') {
        cadPrice = price / currencyRates[fromCurrency];
    }
    
    // Convert to target currency
    if (toCurrency === 'CAD') {
        return cadPrice;
    } else {
        return cadPrice * currencyRates[toCurrency];
    }
}

function formatPrice(price, currency = currentCurrency) {
    const convertedPrice = convertPrice(price);
    
    if (currency === 'NGN') {
        return `₦${Math.round(convertedPrice).toLocaleString()}`;
    } else {
        return `$${convertedPrice.toFixed(2)}`;
    }
}

function updateCurrencyDisplay() {
    // Update all price displays
    const priceElements = [
        'startingBidContent',
        'reservePriceContent', 
        'buyNowPriceContent',
        'regularPriceContent',
        'salePriceContent',
        'wholesalePriceContent'
    ];
    
    priceElements.forEach(elementId => {
        const element = document.getElementById(elementId);
        if (element && element.textContent) {
            const currentText = element.textContent;
            const priceMatch = currentText.match(/[\d,]+\.?\d*/);
            if (priceMatch) {
                const numericPrice = parseFloat(priceMatch[0].replace(/,/g, ''));
                const formattedPrice = formatPrice(numericPrice);
                element.textContent = formattedPrice;
            }
        }
    });
}

// Navigation functionality (removed back button)

// Download result functionality
function downloadResult() {
    if (uploadedImages.length === 0) {
        showToast('No results to download', 'error');
        return;
    }
    
    // Get the latest result (assuming single file processing for now)
    const latestResult = document.getElementById('titleContent')?.textContent;
    if (!latestResult) {
        showToast('No results available to download', 'error');
        return;
    }
    
    // Create download content based on current tab using processors
    let pricingSection = '';
    if (currentTab === 'auction') {
        pricingSection = auctionProcessor.getDownloadContent();
    } else if (currentTab === 'ecommerce') {
        pricingSection = ecommerceProcessor.getDownloadContent();
    } else if (currentTab === 'autos') {
        pricingSection = autosProcessor.getDownloadContent();
    }
    
    // Add currency information
    const currencyInfo = `Currency: ${currentCurrency === 'CAD' ? 'Canadian Dollar (CAD)' : 'Nigerian Naira (NGN)'}`;
    
    const content = `Title: ${document.getElementById('titleContent')?.textContent || 'N/A'}

Pricing:
${pricingSection}

${currencyInfo}

Description:
${document.getElementById('descriptionContent')?.textContent || 'N/A'}

Tags: ${document.getElementById('tagsContent')?.textContent || 'N/A'}

Historic Sales Data:
${document.getElementById('historicSalesDataContent')?.textContent || 'N/A'}`;

    // Create and download file
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `product_listing_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('Listing downloaded successfully!', 'success');
}
