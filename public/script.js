// Global variables
let uploadedImages = [];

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
    initializeTheme();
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
    
    // Theme toggle
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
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
async function processFiles(files) {
    const imageFiles = files.filter(file => 
        file.type.startsWith('image/') || 
        file.name.toLowerCase().endsWith('.heic') || 
        file.name.toLowerCase().endsWith('.heif')
    );
    
    if (imageFiles.length === 0) {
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
            
            // Check if file is HEIC/HEIF and convert it
            if (file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
                showToast('Converting HEIC image...', 'info');
                processedFile = await convertHeicToJpeg(file);
                showToast('HEIC conversion completed!', 'success');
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
    generateBtn.disabled = uploadedImages.length === 0;
}

// Generate listing
async function generateListing() {
    if (uploadedImages.length === 0) {
        showToast('Please upload at least one image', 'error');
        return;
    }
    
    // Show loading modal
    const loadingModal = document.getElementById('loadingModal');
    if (loadingModal) {
        loadingModal.style.display = 'flex';
        // Prevent body scroll when modal is open
        document.body.style.overflow = 'hidden';
        
        // Update loading message for better UX
        const loadingText = loadingModal.querySelector('p');
        if (loadingText) {
            loadingText.textContent = 'Analyzing your product image...';
        }
    } else {
        console.error('Loading modal not found!');
    }
    
    try {
        // Create FormData for file upload
        const formData = new FormData();
        uploadedImages.forEach((imageData, index) => {
            formData.append('images', imageData.file);
        });
        
        // Call backend API
        const response = await fetch('/api/generate', {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to generate listing');
        }
        
        const result = await response.json();
        
        // Debug: Log the entire result
        console.log('API Response:', result);
        
        if (result.success) {
            // Check if we got meaningful content (not just fallback values)
            const hasValidContent = result.data && 
                result.data.title !== 'Product Title' &&
                result.data.description !== 'Product description will be generated here.';
            
            if (hasValidContent) {
                // Display results
                displayResults(result.data);
                
                // Log usage info
                if (result.usage) {
                    console.log('API Usage:', result.usage);
                }
            } else {
                // Show error for invalid/unreadable images
                throw new Error('Unable to analyze the uploaded images. Please try uploading clearer, higher quality photos.');
            }
        } else {
            throw new Error('Failed to generate listing');
        }
        
    } catch (error) {
        console.error('Error generating listing:', error);
        
        // Hide loading modal and restore body scroll
        const loadingModal = document.getElementById('loadingModal');
        if (loadingModal) {
            loadingModal.style.display = 'none';
            document.body.style.overflow = 'auto';
        }
        
        // Show error state
        showErrorState(error.message || 'Error generating listing. Please try again.');
    }
}

// Display results
function displayResults(sections) {
    // Hide loading modal and restore body scroll
    const loadingModal = document.getElementById('loadingModal');
    if (loadingModal) {
        loadingModal.style.display = 'none';
        document.body.style.overflow = 'auto';
    }
    
    // Show results section and content
    resultsSection.style.display = 'block';
    resultsContent.style.display = 'block';
    
    // Populate the UI
    populateResults(sections);
}

// Populate results in UI
function populateResults(sections) {
    console.log('Populating results with sections:', sections);
    
    // Title
    const titleElement = document.getElementById('titleContent');
    if (titleElement) {
        titleElement.textContent = sections.title || 'Product Title';
        console.log('Set title:', sections.title);
    }
    
    // Pricing
    const startingBidElement = document.getElementById('startingBidContent');
    if (startingBidElement) {
        startingBidElement.textContent = sections.startingBid || '$10.00';
        console.log('Set starting bid:', sections.startingBid);
    }
    
    const reserveElement = document.getElementById('reservePriceContent');
    if (reserveElement) {
        reserveElement.textContent = sections.reservePrice || '$15.00';
        console.log('Set reserve price:', sections.reservePrice);
    }
    
    const buyNowElement = document.getElementById('buyNowPriceContent');
    if (buyNowElement) {
        buyNowElement.textContent = sections.buyNowPrice || '$25.00';
        console.log('Set buy now price:', sections.buyNowPrice);
    }
    
    // Description
    const descriptionElement = document.getElementById('descriptionContent');
    if (descriptionElement) {
        let description = sections.description || 'Product description will be generated here.';
        
        // Clean up hyphens in bullet points
        description = description.replace(/^- /gm, '• '); // Replace "- " with "• " at start of lines
        
        descriptionElement.innerHTML = description;
        console.log('Set description:', description);
    }
    
    // Tags
    const tagsContainer = document.getElementById('tagsContent');
    if (tagsContainer) {
        tagsContainer.innerHTML = '';
        const tags = (sections.tags || 'product, item, listing').split(',').map(tag => tag.trim());
        tags.forEach(tag => {
            const tagElement = document.createElement('span');
            tagElement.className = 'tag';
            tagElement.textContent = tag;
            tagsContainer.appendChild(tagElement);
        });
        console.log('Set tags:', sections.tags);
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
        // Convert HEIC to JPEG blob using heic2any library
        const convertedBlob = await heic2any({
            blob: heicFile,
            toType: 'image/jpeg',
            quality: 0.9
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
    document.getElementById('loadingState').style.display = 'none';
    document.getElementById('resultsContent').style.display = 'none';
    document.getElementById('errorState').style.display = 'flex';
    
    // Set error message
    document.getElementById('errorMessage').textContent = message;
    
    // Show results section but with error content
    document.getElementById('resultsSection').style.display = 'block';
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
    const icon = expandBtn.querySelector('i');
    
    if (descriptionBox.classList.contains('expanded')) {
        // Collapse
        descriptionBox.classList.remove('expanded');
        expandBtn.classList.remove('expanded');
        expandBtn.innerHTML = '<i class="fas fa-chevron-down"></i> Show More';
    } else {
        // Expand
        descriptionBox.classList.add('expanded');
        expandBtn.classList.add('expanded');
        expandBtn.innerHTML = '<i class="fas fa-chevron-up"></i> Show Less';
    }
}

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
