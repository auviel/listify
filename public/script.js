/* eslint-disable no-console, no-unused-vars, no-undef */
// Global variables
let uploadedImages = [];
let progressInterval = null;
let currentTab = localStorage.getItem('selectedTab') || 'auction';
let currentCurrency = localStorage.getItem('selectedCurrency') || 'CAD';

const AUCTION_PLATFORM_IDS = ['ebay', 'hibid', 'facebook'];
let currentAuctionPlatform = (() => {
  const saved = localStorage.getItem('selectedAuctionPlatform');
  return AUCTION_PLATFORM_IDS.includes(saved) ? saved : 'ebay';
})();

// Services
let apiService;
let currencyService;
let blobService;

// Processing modules
let auctionProcessor;
let ecommerceProcessor;
let autosProcessor;

// Check if content is valid (not just fallback values)
function checkValidContent (data, businessType) {
  if (!data || typeof data !== 'object') {
    return false;
  }

  // Check title validity - must be meaningful and not fallback
  const titleValid = data.title &&
    data.title !== 'Product Title' &&
    data.title !== 'Product' &&
    data.title !== 'Premium Product' &&
    data.title !== 'Vintage Item' &&
    data.title !== 'Vehicle' &&
    data.title.trim().length > 10; // Increased minimum length for meaningful titles

  // Check description validity - must be substantial content
  const descriptionValid = data.description &&
    data.description !== 'Product description will be generated here.' &&
    data.description !== 'Auction description will be generated here.' &&
    data.description !== 'Automotive description will be generated here.' &&
    data.description.trim().length > 100; // Increased minimum length for meaningful descriptions

  // Check for mock data patterns
  const hasMockData = data.title && (
    data.title.includes('Brand Premium') ||
    data.title.includes('Premium Product') ||
    (data.title.includes('Brand') && data.title.includes('Premium'))
  );

  // For ecommerce, check if we have meaningful pricing data (but don't fail if missing)
  let pricingValid = true;
  if (businessType === 'ecommerce') {
    // Only check pricing if it exists, don't fail if it's missing
    if (data.regularPrice) {
      const hasValidPricing = data.regularPrice !== '$29.99' &&
        data.regularPrice !== '$0.00' &&
        data.regularPrice !== 'N/A';
      pricingValid = hasValidPricing;
    }
  }

  // Check if we have substantial content (not just basic fallbacks)
  const hasSubstantialContent = titleValid && descriptionValid && !hasMockData;

  // Return true if we have any content at all
  const hasAnyContent = data.title && data.title.trim().length > 0 &&
                       data.description && data.description.trim().length > 0;

  return hasAnyContent;
}

/** Collapse stacked <br> so preview spacing stays even (model output often has many breaks). */
function collapsePreviewLineBreaks (html) {
  if (!html || typeof html !== 'string') return '';
  return html.replace(/(?:\s*<br\s*\/?>\s*){2,}/gi, '<br>');
}

// Utility function to convert markdown to HTML
function convertMarkdownToHTML (text) {
  if (!text) return '';
  let html = text;

  // Check if the text already contains HTML tags
  const hasHTMLTags = /<[^>]+>/.test(html);

  if (hasHTMLTags) {
    // Text already contains HTML, clean up nested lists and formatting

    // Step 1: Fix the specific problematic pattern with nested ul/li
    // Pattern: <ul><li style='list-style-type: none;'><ul><li>content</li></ul></li></ul>
    // Should become: <ul><li>content</li></ul>
    html = html.replace(
      /<ul[^>]*>\s*<li[^>]*style='list-style-type:\s*none;'[^>]*>\s*<ul[^>]*>\s*<li[^>]*>(.*?)<\/li>\s*<\/ul>\s*<\/li>\s*<\/ul>/g,
      '<ul><li>$1</li></ul>'
    );

    // Step 2: Fix general nested ul/li patterns
    html = html.replace(
      /<ul[^>]*>\s*<li[^>]*>\s*<ul[^>]*>\s*<li[^>]*>(.*?)<\/li>\s*<\/ul>\s*<\/li>\s*<\/ul>/g,
      '<ul><li>$1</li></ul>'
    );

    // Step 3: Remove empty list items and clean up spacing
    html = html.replace(/<li[^>]*>\s*&nbsp;\s*<\/li>/g, '');
    html = html.replace(/<li[^>]*>\s*<ul[^>]*>\s*<\/ul>\s*<\/li>/g, '');
    html = html.replace(/<li[^>]*>\s*<\/li>/g, '');

    // Step 4: Clean up extra spacing and line breaks
    html = html.replace(/&nbsp;\s*/g, '');

    // Fix <br> tags inside <ul> elements - remove them
    html = html.replace(/<ul[^>]*>(\s*<br>\s*)*/g, '<ul>');
    html = html.replace(/(\s*<br>\s*)*<\/ul>/g, '</ul>');
    html = html.replace(/<li[^>]*>(\s*<br>\s*)*/g, '<li>');
    html = html.replace(/(\s*<br>\s*)*<\/li>/g, '</li>');

    // Normalize <br> spacing (do not re-introduce double breaks)
    html = html.replace(/\s*<br\s*\/?>\s*/gi, '<br>');

    // Step 5: Remove empty paragraphs and clean up structure
    html = html.replace(/<p>\s*<\/p>/g, '');

    // Step 6: Final cleanup - remove any remaining problematic patterns
    html = html.replace(/<ul[^>]*>\s*<li[^>]*>\s*<ul[^>]*>/g, '<ul>');
    html = html.replace(/<\/ul>\s*<\/li>\s*<\/ul>/g, '</ul>');

    // Step 7: Clean up any remaining malformed list structures
    html = html.replace(/<ul[^>]*>\s*<\/ul>/g, '');
    html = html.replace(/<li[^>]*>\s*<ul[^>]*>/g, '<li>');
    html = html.replace(/<\/ul>\s*<\/li>/g, '</li>');

    // Step 8: Fix FAQ section structure
    // Handle FAQ Q&A pairs that are wrapped in separate ul elements
    html = html.replace(
      /<strong>FAQ<\/strong><br><ul><br><li><strong>Q: ([^<]+)<\/strong><\/li><br><\/ul><br>\s*A: ([^<]+)<br>/g,
      '<strong>FAQ</strong><br><ul><li><strong>Q: $1</strong><br>A: $2</li></ul>'
    );

    // Fix remaining FAQ patterns
    html = html.replace(
      /<ul><br><li><strong>Q: ([^<]+)<\/strong><\/li><br><\/ul><br>\s*A: ([^<]+)<br>/g,
      '<li><strong>Q: $1</strong><br>A: $2</li>'
    );

    // Step 9: Group consecutive list items into single lists
    // First, let's identify and group consecutive <ul><li>...</li></ul> patterns
    const lines = html.split('\n');
    const processedLines = [];
    let inListGroup = false;
    let listItems = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Check if this line is a single-item list
      if (line.match(/<ul[^>]*><li[^>]*>.*<\/li><\/ul>/)) {
        if (!inListGroup) {
          inListGroup = true;
          listItems = [];
        }
        // Extract the list item content
        const match = line.match(/<ul[^>]*><li[^>]*>(.*)<\/li><\/ul>/);
        if (match) {
          listItems.push(match[1]);
        }
      } else {
        // If we were in a list group, close it
        if (inListGroup) {
          if (listItems.length > 0) {
            processedLines.push('<ul>');
            listItems.forEach((item) => {
              processedLines.push(`<li>${item}</li>`);
            });
            processedLines.push('</ul>');
          }
          inListGroup = false;
          listItems = [];
        }
        processedLines.push(line);
      }
    }

    // Close any remaining list group
    if (inListGroup && listItems.length > 0) {
      processedLines.push('<ul>');
      listItems.forEach((item) => {
        processedLines.push(`<li>${item}</li>`);
      });
      processedLines.push('</ul>');
    }

    html = processedLines.join('\n');

    return collapsePreviewLineBreaks(stripListInteriorLineBreaks(html));
  }

  // Convert markdown to HTML for plain text
  // Convert headers
  html = html.replace(/^# (.*$)/gim, '<h6>$1</h6>');
  html = html.replace(/^## (.*$)/gim, '<h6>$1</h6>');
  html = html.replace(/^### (.*$)/gim, '<h6>$1</h6>');
  html = html.replace(/^#### (.*$)/gim, '<strong>$1</strong>');

  // Convert bold text
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  // Convert bullet points to HTML lists (one contiguous <ul>…</ul> per list — no \n between <li>s)
  const lines = html.split('\n');
  const processedLines = [];
  let inList = false;
  let listItems = [];

  const flushList = () => {
    if (!inList) return;
    if (listItems.length > 0) {
      processedLines.push(
        '<ul>' +
          listItems.map((item) => `<li>${item}</li>`).join('') +
          '</ul>'
      );
    }
    inList = false;
    listItems = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      if (!inList) {
        processedLines.push('');
      } else {
        let j = i + 1;
        while (j < lines.length && lines[j].trim() === '') {
          j++;
        }
        if (j < lines.length && /^[-*] /.test(lines[j])) {
          continue;
        }
        flushList();
        processedLines.push('');
      }
      continue;
    }

    if (line.match(/^[-*] /)) {
      if (!inList) {
        inList = true;
        listItems = [];
      }
      const listItem = line.replace(/^[-*] /, '').trim();
      listItems.push(listItem);
    } else {
      flushList();
      processedLines.push(line);
    }
  }

  flushList();

  html = processedLines.join('\n');

  // One visual break per paragraph run (double <br> looked like random huge gaps)
  html = html.replace(/\n{2,}/g, '<br>');
  html = html.replace(/\n/g, '<br>');

  return collapsePreviewLineBreaks(stripListInteriorLineBreaks(html));
}

/** Remove <br> accidentally placed inside/around list tags (e.g. pasted HTML). */
function stripListInteriorLineBreaks (html) {
  if (!html || typeof html !== 'string') return html;
  return html
    .replace(/(?:<br\s*\/?>\s*)+(?=<li\b)/gi, '')
    .replace(/(?:<\/li>\s*)(?:<br\s*\/?>\s*)+/gi, '</li>')
    .replace(/(?:<ul\b[^>]*>)\s*(?:<br\s*\/?>\s*)+/gi, '<ul>')
    .replace(/(?:<ol\b[^>]*>)\s*(?:<br\s*\/?>\s*)+/gi, '<ol>')
    .replace(/(?:<br\s*\/?>\s*)+(?=<\/(?:ul|ol)>)/gi, '')
    .replace(/<\/ul>\s*(?:<br\s*\/?>\s*)+(?=<ul\b)/gi, '</ul>')
    .replace(/<\/ol>\s*(?:<br\s*\/?>\s*)+(?=<ol\b)/gi, '</ol>');
}

/** Plain clipboard text from preview: strip markdown markers users should not paste. */
function stripMarkdownToPlainText (text) {
  if (!text) return '';
  let t = String(text);
  t = t.replace(/\*\*([\s\S]*?)\*\*/g, '$1');
  t = t.replace(/\*([^*\n]+)\*/g, '$1');
  t = t.replace(/^#{1,6}\s+/gm, '');
  t = t.replace(/`{3}[\s\S]*?`{3}/g, '');
  t = t.replace(/`([^`]+)`/g, '$1');
  return t.replace(/\r\n/g, '\n').trim();
}

// DOM elements
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const imagePreview = document.getElementById('imagePreview');
const generateBtn = document.getElementById('generateBtn');
const resultsSection = document.getElementById('resultsSection');
const loadingState = document.getElementById('loadingState');
const resultsContent = document.getElementById('resultsContent');

const AI_MODEL_LABELS = {
  auto: 'Auto (Recommended)',
  'gpt-4o-mini': 'GPT-4o-mini',
  'gpt-5-mini': 'GPT-5 mini',
  'claude-3-5-haiku': 'Claude 3.5 Haiku',
  'claude-3-5-sonnet': 'Claude 3.5 Sonnet'
};

const TAB_MOBILE_ICONS = {
  auction: 'iconoir-hammer',
  ecommerce: 'iconoir-shop-window',
  health: 'iconoir-pharmacy-cross-tag',
  autos: 'iconoir-car'
};

const TAB_MOBILE_LABELS = {
  auction: 'Auction',
  ecommerce: 'Ecommerce',
  health: 'Health',
  autos: 'Autos'
};

const CURRENCY_LABELS = {
  CAD: 'CAD $',
  NGN: 'NGN ₦'
};

const AUCTION_PLATFORM_LABELS = {
  ebay: 'eBay',
  hibid: 'HiBid',
  facebook: 'Facebook Marketplace'
};

function getCurrencyValue () {
  const el = document.getElementById('currencyValue');
  return el ? el.value : currentCurrency;
}

function setCurrencyValue (value, { closeList = true } = {}) {
  if (value !== 'CAD' && value !== 'NGN') return;
  const hidden = document.getElementById('currencyValue');
  const label = document.getElementById('currencySelectLabel');
  const list = document.getElementById('currencySelectList');
  const trigger = document.getElementById('currencySelectTrigger');
  if (hidden) hidden.value = value;
  if (label) label.textContent = CURRENCY_LABELS[value] || value;

  const listEl = document.getElementById('currencySelectList');
  if (listEl) {
    listEl.querySelectorAll('.model-select-option').forEach((opt) => {
      const sel = opt.dataset.value === value;
      opt.classList.toggle('model-select-option-active', sel);
      opt.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
  }
  if (closeList && list) {
    list.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  currentCurrency = value;
  localStorage.setItem('selectedCurrency', currentCurrency);
  if (currencyService) {
    currencyService.updateCurrencyDisplay(currentCurrency);
  }
}

function closeCurrencyList () {
  const list = document.getElementById('currencySelectList');
  const trigger = document.getElementById('currencySelectTrigger');
  if (list) list.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function getAuctionPlatformValue () {
  const el = document.getElementById('auctionPlatformValue');
  return el ? el.value : currentAuctionPlatform;
}

function setAuctionPlatformValue (value, { closeList = true } = {}) {
  if (!AUCTION_PLATFORM_IDS.includes(value)) return;
  const hidden = document.getElementById('auctionPlatformValue');
  const label = document.getElementById('auctionPlatformSelectLabel');
  const list = document.getElementById('auctionPlatformSelectList');
  const trigger = document.getElementById('auctionPlatformSelectTrigger');
  if (hidden) hidden.value = value;
  if (label) label.textContent = AUCTION_PLATFORM_LABELS[value] || value;

  const listEl = document.getElementById('auctionPlatformSelectList');
  if (listEl) {
    listEl.querySelectorAll('.model-select-option').forEach((opt) => {
      const sel = opt.dataset.value === value;
      opt.classList.toggle('model-select-option-active', sel);
      opt.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
  }
  if (closeList && list) {
    list.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  currentAuctionPlatform = value;
  localStorage.setItem('selectedAuctionPlatform', value);
}

function closeAuctionPlatformList () {
  const list = document.getElementById('auctionPlatformSelectList');
  const trigger = document.getElementById('auctionPlatformSelectTrigger');
  if (list) list.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function initAuctionPlatformCustomSelect () {
  const root = document.getElementById('auctionPlatformSelectRoot');
  const trigger = document.getElementById('auctionPlatformSelectTrigger');
  const list = document.getElementById('auctionPlatformSelectList');
  const hidden = document.getElementById('auctionPlatformValue');
  if (!root || !trigger || !list || !hidden) return;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = list.hidden;
    list.hidden = !opening;
    trigger.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });

  list.querySelectorAll('.model-select-option').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      setAuctionPlatformValue(opt.dataset.value, { closeList: true });
    });
  });

  document.addEventListener('click', (e) => {
    if (!root.contains(e.target)) {
      closeAuctionPlatformList();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAuctionPlatformList();
    }
  });

  setAuctionPlatformValue(currentAuctionPlatform, { closeList: true });
}

function syncAuctionPlatformSectionVisibility () {
  const el = document.getElementById('auctionPlatformSection');
  if (!el) return;
  const show = currentTab === 'auction' && uploadedImages.length >= 1;
  el.style.display = show ? 'block' : 'none';
}

function initCurrencyCustomSelect () {
  const root = document.getElementById('currencySelectRoot');
  const trigger = document.getElementById('currencySelectTrigger');
  const list = document.getElementById('currencySelectList');
  const hidden = document.getElementById('currencyValue');
  if (!root || !trigger || !list || !hidden) return;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = list.hidden;
    list.hidden = !opening;
    trigger.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });

  trigger.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    e.preventDefault();
    closeCurrencyList();
    refreshRates();
  });

  list.querySelectorAll('.model-select-option').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      setCurrencyValue(opt.dataset.value, { closeList: true });
    });
  });

  document.addEventListener('click', (e) => {
    if (!root.contains(e.target)) {
      closeCurrencyList();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeCurrencyList();
    }
  });

  const initial = currentCurrency === 'NGN' ? 'NGN' : 'CAD';
  setCurrencyValue(initial, { closeList: true });
}

function getAiModelValue () {
  const el = document.getElementById('aiModelValue');
  return el ? el.value : 'auto';
}

function setAiModelValue (value, { closeList = true } = {}) {
  const hidden = document.getElementById('aiModelValue');
  const label = document.getElementById('aiModelSelectLabel');
  const list = document.getElementById('aiModelSelectList');
  const trigger = document.getElementById('aiModelSelectTrigger');
  if (hidden) hidden.value = value;
  if (label) label.textContent = AI_MODEL_LABELS[value] || value;

  const listEl = document.getElementById('aiModelSelectList');
  if (listEl) {
    listEl.querySelectorAll('.model-select-option').forEach((opt) => {
      const sel = opt.dataset.value === value;
      opt.classList.toggle('model-select-option-active', sel);
      opt.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
  }
  if (closeList && list) {
    list.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }
}

function closeAiModelList () {
  const list = document.getElementById('aiModelSelectList');
  const trigger = document.getElementById('aiModelSelectTrigger');
  if (list) list.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function initAiModelCustomSelect () {
  const root = document.getElementById('aiModelSelectRoot');
  const trigger = document.getElementById('aiModelSelectTrigger');
  const list = document.getElementById('aiModelSelectList');
  const hidden = document.getElementById('aiModelValue');
  if (!root || !trigger || !list || !hidden) return;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = list.hidden;
    list.hidden = !opening;
    trigger.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });

  list.querySelectorAll('.model-select-option').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      setAiModelValue(opt.dataset.value, { closeList: true });
    });
  });

  document.addEventListener('click', (e) => {
    if (!root.contains(e.target)) {
      closeAiModelList();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAiModelList();
    }
  });

  setAiModelValue(hidden.value || 'auto', { closeList: true });
  updateModelSelectorForTab();
}

function closeTabMobileList () {
  const list = document.getElementById('tabSelectMobileList');
  const trigger = document.getElementById('tabSelectMobileTrigger');
  if (list) list.hidden = true;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function syncTabMobileSelectUI () {
  const icon = document.getElementById('tabSelectMobileIcon');
  const text = document.getElementById('tabSelectMobileText');
  if (icon && text) {
    const ic = TAB_MOBILE_ICONS[currentTab] || TAB_MOBILE_ICONS.auction;
    icon.className = ic;
    text.textContent = TAB_MOBILE_LABELS[currentTab] || 'Auction';
  }
  const list = document.getElementById('tabSelectMobileList');
  if (list) {
    list.querySelectorAll('.tab-select-mobile-option').forEach((opt) => {
      const sel = opt.dataset.tab === currentTab;
      opt.classList.toggle('tab-select-mobile-option-active', sel);
      opt.setAttribute('aria-selected', sel ? 'true' : 'false');
    });
  }
}

function initTabMobileSelect () {
  const root = document.getElementById('tabSelectMobile');
  const trigger = document.getElementById('tabSelectMobileTrigger');
  const list = document.getElementById('tabSelectMobileList');
  if (!root || !trigger || !list) return;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = list.hidden;
    list.hidden = !opening;
    trigger.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });

  list.querySelectorAll('.tab-select-mobile-option').forEach((opt) => {
    opt.addEventListener('click', (e) => {
      e.stopPropagation();
      if (opt.disabled) return;
      const tab = opt.dataset.tab;
      if (tab) {
        closeTabMobileList();
        switchTab(tab);
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!root.contains(e.target)) {
      closeTabMobileList();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeTabMobileList();
    }
  });
}

// Initialize the application
document.addEventListener('DOMContentLoaded', async function () {
  await initializeServices();
  initializeProcessors();
  initializeEventListeners();
  initializeTheme();
  initializeTabState();
});

// Initialize services
async function initializeServices () {
  apiService = new ApiService();
  currencyService = new CurrencyService();
  blobService = new BlobService();
  await currencyService.initialize();
}

// Initialize tab state from localStorage
function initializeTabState () {
  // Get the saved tab from localStorage (already set in global variable)
  const savedTab = localStorage.getItem('selectedTab') || 'auction';

  // Validate that the saved tab is valid
  const validTabs = ['auction', 'ecommerce', 'autos', 'health'];
  if (!validTabs.includes(savedTab)) {
    // If invalid tab, reset to default
    currentTab = 'auction';
    localStorage.setItem('selectedTab', 'auction');
  } else {
    currentTab = savedTab;
  }

  if (currentTab === 'ecommerce' || currentTab === 'autos') {
    currentTab = 'auction';
    localStorage.setItem('selectedTab', 'auction');
  }

  // Update the UI to reflect the saved tab
  updateTabButtons();
  updateUIForTab(currentTab);
}

// Update tab button states
function updateTabButtons () {
  document.querySelectorAll('.tab-navigation-desktop .tab-btn').forEach((btn) => {
    btn.classList.remove('active');
  });

  const currentTabButton = document.querySelector(
    `.tab-navigation-desktop .tab-btn[data-tab='${currentTab}']`
  );
  if (currentTabButton) {
    currentTabButton.classList.add('active');
  }

  syncTabMobileSelectUI();
}

// Initialize processing modules
function initializeProcessors () {
  try {
    auctionProcessor = new AuctionProcessor();
    ecommerceProcessor = new EcommerceProcessor();
    autosProcessor = new AutosProcessor();
  } catch (error) {
    console.warn('Some processors failed to initialize:', error);
  }
}

// Initialize event listeners
function initializeEventListeners () {
  // File input change
  if (fileInput) {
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

  initCurrencyCustomSelect();

  // Additional notes character count
  const additionalNotes = document.getElementById('additionalNotes');
  const charCount = document.getElementById('charCount');
  if (additionalNotes && charCount) {
    additionalNotes.addEventListener('input', function () {
      const length = this.value.length;
      charCount.textContent = `${length}/1000 characters`;

      // Change color based on character count
      if (length > 900) {
        charCount.style.color = 'var(--warning-color)';
      } else if (length > 800) {
        charCount.style.color = 'var(--info-color)';
      } else {
        charCount.style.color = 'var(--text-muted)';
      }
    });
  }

  initAiModelCustomSelect();
  initAuctionPlatformCustomSelect();
  initTabMobileSelect();

  const addMoreImagesBtn = document.getElementById('addMoreImagesBtn');
  if (addMoreImagesBtn) {
    addMoreImagesBtn.addEventListener('click', () => {
      if (addMoreImagesBtn.disabled) return;
      revealUploadAreaAndScroll();
    });
  }

  syncUploadAreaVisibility();
}

// Handle upload click
function handleUploadClick (event) {
  // Prevent event bubbling if clicking on the button
  if (
    event.target.closest('.modern-upload-btn') ||
    event.target.closest('.upload-btn')
  ) {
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
function handleFileSelect (event) {
  const files = Array.from(event.target.files);
  if (files.length > 0) {
    processFiles(files);
  }
}

// Handle paste events
function handlePaste (event) {
  const items = Array.from(event.clipboardData.items);
  const imageItems = items.filter((item) => item.type.startsWith('image/'));

  if (imageItems.length > 0) {
    event.preventDefault();

    // Show paste feedback only when drop zone is visible
    if (uploadArea && uploadArea.offsetParent !== null) {
      uploadArea.classList.add('paste-active');
    }

    imageItems.forEach((item) => {
      const file = item.getAsFile();
      if (file) {
        processFiles([file]);
      }
    });

    showToast('Image pasted successfully!', 'success');

    // Remove paste feedback after a short delay
    setTimeout(() => {
      if (uploadArea) {
        uploadArea.classList.remove('paste-active');
      }
    }, 1000);
  }
}

// Handle drag over
function handleDragOver (event) {
  event.preventDefault();
  if (uploadArea) {
    uploadArea.classList.add('dragover');
  }
}

// Handle drag leave
function handleDragLeave (event) {
  event.preventDefault();
  if (uploadArea) {
    uploadArea.classList.remove('dragover');
  }
}

// Handle drop
function handleDrop (event) {
  event.preventDefault();
  if (uploadArea) {
    uploadArea.classList.remove('dragover');
  }

  const files = Array.from(event.dataTransfer.files);
  processFiles(files);
}

// Compress image to reduce file size
async function compressImage (file, maxWidth = 1920, maxHeight = 1920, quality = 0.8) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    img.onload = function () {
      // Calculate new dimensions while maintaining aspect ratio
      let { width, height } = img;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width *= ratio;
        height *= ratio;
      }

      canvas.width = width;
      canvas.height = height;

      // Draw and compress
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/jpeg', quality);
    };

    img.src = URL.createObjectURL(file);
  });
}

// Process uploaded files
async function processFiles (files) {
  const imageFiles = files.filter(
    (file) =>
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
      if (
        file.name.toLowerCase().endsWith('.heic') ||
        file.name.toLowerCase().endsWith('.heif')
      ) {
        // Double-check file type to avoid processing non-HEIC files
        if (
          file.type === 'image/heic' ||
          file.type === 'image/heif' ||
          file.name.toLowerCase().endsWith('.heic') ||
          file.name.toLowerCase().endsWith('.heif')
        ) {
          showToast('Converting HEIC image...', 'info');
          try {
            processedFile = await convertHeicToJpeg(file);
            showToast('HEIC conversion completed!', 'success');
          } catch (conversionError) {
            console.error('HEIC conversion failed:', conversionError);
            showToast(
              'HEIC conversion failed. Using original file.',
              'warning'
            );
            processedFile = file; // Use original file if conversion fails
          }
        }
      } else {
        // File is not HEIC/HEIF, use as-is
      }

      // Compress image if it's larger than 2MB (more aggressive for Vercel limits)
      if (processedFile.size > 2 * 1024 * 1024) {
        showToast('Compressing large image...', 'info');
        try {
          // Use more aggressive compression for larger files
          const quality = processedFile.size > 10 * 1024 * 1024 ? 0.6 : 0.7;
          const maxWidth = processedFile.size > 10 * 1024 * 1024 ? 1200 : 1600;
          const compressedBlob = await compressImage(processedFile, maxWidth, maxWidth, quality);

          // Create a new File object with the compressed blob
          processedFile = new File([compressedBlob], processedFile.name, {
            type: 'image/jpeg',
            lastModified: processedFile.lastModified
          });
          showToast(`Image compressed from ${Math.round(processedFile.size / 1024 / 1024)}MB to ${Math.round(compressedBlob.size / 1024 / 1024)}MB`, 'success');
        } catch (compressionError) {
          console.error('Image compression failed:', compressionError);
          showToast('Compression failed, using original file', 'warning');
        }
      }

      const reader = new FileReader();
      reader.onload = function (e) {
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
function displayImagePreview (imageData) {
  if (!imagePreview) {
    console.error('Image preview element not found!');
    return;
  }

  const previewItem = document.createElement('div');
  previewItem.className = 'preview-item';
  previewItem.dataset.id = imageData.id;

  previewItem.innerHTML = `
        <img src='${imageData.dataUrl}' alt='Product image'>
        <button class='remove-btn' onclick='removeImage('${imageData.id}')'>
            <i class='iconoir-xmark'></i>
        </button>
    `;

  imagePreview.appendChild(previewItem);

  // Show the image preview section when first image is added
  const imagePreviewSection = document.getElementById('imagePreviewSection');
  if (imagePreviewSection) {
    imagePreviewSection.style.display = 'block';
  }

  // Show additional notes section when first image is added
  const additionalNotesSection = document.getElementById('additionalNotesSection');
  if (additionalNotesSection) {
    additionalNotesSection.style.display = 'block';
    if (uploadedImages.length === 1) {
      additionalNotesSection.classList.add('is-notes-collapsed');
      const notesToggle = document.getElementById('notesSectionToggle');
      if (notesToggle) notesToggle.setAttribute('aria-expanded', 'false');
    }
  }

  // Show model selector section when first image is added
  const modelSelectorSection = document.getElementById('modelSelectorSection');
  if (modelSelectorSection) {
    modelSelectorSection.style.display = 'block';
    updateModelSelectorForTab();
  }

  syncUploadAreaVisibility();
  syncAuctionPlatformSectionVisibility();
}

// Remove image
function removeImage (imageId) {
  uploadedImages = uploadedImages.filter((img) => img.id !== imageId);
  const previewItem = document.querySelector(`[data-id='${imageId}']`);
  if (previewItem) {
    previewItem.remove();
  }

  // Hide the image preview section if no images remain
  if (uploadedImages.length === 0) {
    const imagePreviewSection = document.getElementById('imagePreviewSection');
    if (imagePreviewSection) {
      imagePreviewSection.style.display = 'none';
    }

    // Hide additional notes section if no images remain
    const additionalNotesSection = document.getElementById('additionalNotesSection');
    if (additionalNotesSection) {
      additionalNotesSection.style.display = 'none';
      additionalNotesSection.classList.add('is-notes-collapsed');
      const notesToggle = document.getElementById('notesSectionToggle');
      if (notesToggle) notesToggle.setAttribute('aria-expanded', 'false');
    }

    // Hide model selector section if no images remain
    const modelSelectorSection = document.getElementById('modelSelectorSection');
    if (modelSelectorSection) {
      modelSelectorSection.style.display = 'none';
    }

    const auctionPlatformSection = document.getElementById('auctionPlatformSection');
    if (auctionPlatformSection) {
      auctionPlatformSection.style.display = 'none';
    }
  }

  updateGenerateButton();
  syncUploadAreaVisibility();
  syncAuctionPlatformSectionVisibility();
}

// Update generate button state
function updateGenerateButton () {
  if (generateBtn) {
    generateBtn.disabled = uploadedImages.length === 0;
  }
}

/**
 * When at least one image exists: hide main drop zone, show "Add" beside previews.
 * When none: show drop zone, hide "Add".
 */
function syncUploadAreaVisibility () {
  const area = document.getElementById('uploadArea');
  const btn = document.getElementById('addMoreImagesBtn');
  const maxImages = window.APP_CONFIG?.maxImages || 10;

  if (!area) return;

  if (uploadedImages.length >= 1) {
    area.style.display = 'none';
    if (btn) {
      btn.style.display = 'flex';
      btn.disabled = uploadedImages.length >= maxImages;
    }
  } else {
    area.style.display = '';
    if (btn) {
      btn.style.display = 'none';
      btn.disabled = false;
    }
  }
}

function revealUploadAreaAndScroll () {
  const area = document.getElementById('uploadArea');
  if (!area) return;
  area.style.display = '';
  requestAnimationFrame(() => {
    area.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

// Generate listing with retry mechanism
async function generateListing (retryCount = 0) {
  if (uploadedImages.length === 0) {
    showToast('Please upload at least one image', 'error');
    return;
  }

  // Prevent multiple simultaneous requests
  if (generateBtn && generateBtn.disabled) {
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
      const retryText =
        retryCount > 0 ? ` (retry ${retryCount}/${maxRetries})` : '';
      loadingText.textContent = `Analyzing your ${imageCount} product ${imageText}...${retryText}`;
    }

    // Start progress indicator
    startProgressIndicator();
  } else {
    console.error('Loading modal not found!');
  }

  try {
    // Check if any files are too large for direct upload (4MB limit for Vercel)
    const imageFiles = uploadedImages.map((img) => img.file);
    const hasLargeFiles = imageFiles.some(file => file.size > 4 * 1024 * 1024);

    let result;

    if (hasLargeFiles) {
      // Use blob upload for large files
      console.log('Large files detected, using blob upload...');
      showToast('Uploading large images to cloud storage...', 'info');

      // Upload files to blob storage
      const blobUrls = await blobService.uploadMultipleToBlob(imageFiles);
      console.log('Files uploaded to blob storage:', blobUrls);

      // Get processor-specific AI prompt
      let aiPrompt = '';
      if (currentTab === 'auction') {
        aiPrompt = (auctionProcessor && auctionProcessor.buildAIPrompt)
          ? auctionProcessor.buildAIPrompt({
            platform: getAuctionPlatformValue()
          })
          : 'Generate auction listing content';
      } else if (currentTab === 'ecommerce') {
        aiPrompt = (ecommerceProcessor && ecommerceProcessor.buildAIPrompt)
          ? ecommerceProcessor.buildAIPrompt({})
          : 'Generate ecommerce listing content';
      } else if (currentTab === 'autos') {
        aiPrompt = (autosProcessor && autosProcessor.buildAIPrompt)
          ? autosProcessor.buildAIPrompt({})
          : 'Generate automotive listing content';
      } else if (currentTab === 'health') {
        // Health tab uses Claude service, no custom AI prompt needed
        aiPrompt = 'Generate health/pharmaceutical listing content';
      }

      // Get additional notes
      const additionalNotes = document.getElementById('additionalNotes');
      const notesValue = additionalNotes && additionalNotes.value.trim() ? additionalNotes.value.trim() : null;

      const modelValue = getAiModelValue();

      // Generate listing from blob URLs
      result = await blobService.generateListingFromBlobs(
        blobUrls,
        currentTab,
        aiPrompt,
        notesValue,
        modelValue
      );
    } else {
      // Use regular form upload for small files
      const formData = apiService.createFormData(imageFiles, currentTab);

      // Get processor-specific AI prompt
      let aiPrompt = '';
      if (currentTab === 'auction') {
        aiPrompt = (auctionProcessor && auctionProcessor.buildAIPrompt)
          ? auctionProcessor.buildAIPrompt({
            platform: getAuctionPlatformValue()
          })
          : 'Generate auction listing content';
      } else if (currentTab === 'ecommerce') {
        aiPrompt = (ecommerceProcessor && ecommerceProcessor.buildAIPrompt)
          ? ecommerceProcessor.buildAIPrompt({})
          : 'Generate ecommerce listing content';
      } else if (currentTab === 'autos') {
        aiPrompt = (autosProcessor && autosProcessor.buildAIPrompt)
          ? autosProcessor.buildAIPrompt({})
          : 'Generate automotive listing content';
      } else if (currentTab === 'health') {
        // Health tab uses Claude service, no custom AI prompt needed
        aiPrompt = 'Generate health/pharmaceutical listing content';
      }

      if (aiPrompt) {
        formData.append('aiPrompt', aiPrompt);
      }

      // Add additional notes if provided
      const additionalNotes = document.getElementById('additionalNotes');
      if (additionalNotes && additionalNotes.value.trim()) {
        formData.append('additionalNotes', additionalNotes.value.trim());
      }

      formData.append('aiModel', getAiModelValue());

      // Call backend API using service
      result = await apiService.generateListing(formData);
    }

    if (result.success) {
      // Store model used for display
      window.lastModelUsed = result.modelUsed;

      // Check if we got meaningful content (not just fallback values)
      const hasValidContent = checkValidContent(result.data, currentTab);

      if (hasValidContent) {
        // Display results
        displayResults(result.data);
      } else {
        // Show error for invalid/unreadable images
        throw new Error(
          'Unable to analyze the uploaded images. Please try uploading clearer, higher quality photos.'
        );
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
      errorMessage =
        'Request timeout. The analysis is taking too long. Please try with fewer or smaller images.';
    } else if (error.message.includes('timeout')) {
      errorMessage =
        'Request timeout. Please try with smaller images or fewer images.';
      shouldRetry = retryCount < maxRetries;
    } else if (error.message.includes('quota')) {
      errorMessage = 'API quota exceeded. Please try again later.';
    } else if (error.message.includes('rate limit')) {
      errorMessage =
        'Too many requests. Please wait a moment before trying again.';
      shouldRetry = retryCount < maxRetries;
    } else if (error.message) {
      errorMessage = error.message;
      shouldRetry = retryCount < maxRetries;
    }

    // Retry logic
    if (shouldRetry) {
      showToast(
        `Retrying... (attempt ${retryCount + 1}/${maxRetries + 1})`,
        'info'
      );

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
function displayResults (sections) {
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
function populateResults (sections) {
  // Title
  const titleElement = document.getElementById('titleContent');
  if (titleElement) {
    titleElement.textContent = sections.title || 'Product Title';
  }

  // Show model used (if available)
  if (window.lastModelUsed) {
    console.log(`✅ Generated using ${window.lastModelUsed}`);
    // You could add a small indicator in the UI here if desired
  }

  // Pricing - use appropriate processor

  try {
    if (currentTab === 'auction') {
      if (auctionProcessor && auctionProcessor.populateResults) {
        auctionProcessor.populateResults(sections);
      }
    } else if (currentTab === 'ecommerce') {
      if (ecommerceProcessor && ecommerceProcessor.populateResults) {
        ecommerceProcessor.populateResults(sections);
      }
    } else if (currentTab === 'autos') {
      if (autosProcessor && autosProcessor.populateResults) {
        autosProcessor.populateResults(sections);
      }
    } else if (currentTab === 'health') {
      // Health tab uses ecommerce processor for UI display
      if (ecommerceProcessor && ecommerceProcessor.populateResults) {
        ecommerceProcessor.populateResults(sections);
      }
    }
  } catch (error) {
    console.error('Error in processor populateResults:', error);
    // Fallback to basic display
  }

  // Historic Sales Data
  const historicSalesDataElement = document.getElementById(
    'historicSalesDataContent'
  );
  if (historicSalesDataElement) {
    let historicData =
      sections.historicSalesData ||
      'Market research data will be included here.';

    // Format the historic data for better display
    historicData = historicData
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>');

    historicSalesDataElement.innerHTML = historicData;
    historicSalesDataElement.setAttribute(
      'data-full-text',
      sections.historicSalesData ||
        'Market research data will be included here.'
    );
  }

  // Description
  const descriptionElement = document.getElementById('descriptionContent');
  const previewElement = document.getElementById('descriptionPreviewContent');
  const codeElement = document.getElementById('descriptionCodeContent');

  if (descriptionElement) {
    const description =
      sections.description || 'Product description will be generated here.';

    // Convert markdown to HTML
    const htmlDescription = convertMarkdownToHTML(description);

    // Display raw description in textarea (for editing)
    descriptionElement.value = description;
    descriptionElement.setAttribute('data-full-text', description);

    // Display formatted HTML in preview
    if (previewElement) {
      previewElement.innerHTML = htmlDescription;
    }

    // Display formatted HTML code in code tab
    if (codeElement) {
      codeElement.textContent = htmlDescription;
    }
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
      tags = tagsText
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);
    } else if (tagsText.includes('\n')) {
      // Newline-separated tags
      tags = tagsText
        .split('\n')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);
    } else if (tagsText.includes('•')) {
      // Bullet point separated tags
      tags = tagsText
        .split('•')
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0);
    } else {
      // Single tag or space-separated
      tags = tagsText.split(/\s+/).filter((tag) => tag.length > 0);
    }

    // Remove any empty tags and limit to reasonable number
    tags = tags.filter((tag) => tag.length > 0).slice(0, 20);

    // If no valid tags found, use defaults
    if (tags.length === 0) {
      tags = ['product', 'item', 'listing'];
    }

    tags.forEach((tag) => {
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
    resultsImagePreview.innerHTML = `<img src='${firstImage.dataUrl}' alt='Product preview' style='width: 100%; height: 100%; object-fit: cover;'>`;
  }

  // Hide upload section and show results
  document.querySelector('.upload-section').style.display = 'none';
  document.getElementById('resultsSection').style.display = 'block';
}

// Copy to clipboard
async function copyToClipboard (elementId, type) {
  const element = document.getElementById(elementId);
  let textToCopy = '';

  if (type === 'tags') {
    // For tags, copy all tag text
    const tags = element.querySelectorAll('.tag');
    textToCopy = Array.from(tags)
      .map((tag) => tag.textContent)
      .join(', ');
  } else if (type === 'description') {
    // For description, always copy the full text regardless of expansion state
    // Get the original full text from a data attribute or the element's full content
    textToCopy = element.getAttribute('data-full-text') || element.textContent;
  } else {
    textToCopy = element.textContent;
  }

  try {
    await navigator.clipboard.writeText(textToCopy);
    showToast(
      `${type.charAt(0).toUpperCase() + type.slice(1)} copied to clipboard!`,
      'success'
    );
  } catch (err) {
    // Fallback for older browsers
    const textArea = document.createElement('textarea');
    textArea.value = textToCopy;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
    showToast(
      `${type.charAt(0).toUpperCase() + type.slice(1)} copied to clipboard!`,
      'success'
    );
  }
}

// Show toast notification
function showToast (message, type = 'info') {
  const toast = document.getElementById('toast');
  if (!toast) return;

  if (toast._hideTimer) {
    clearTimeout(toast._hideTimer);
    toast._hideTimer = null;
  }

  toast.textContent = message;
  toast.className = `toast ${type}`;
  toast.classList.add('show');

  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('show');
    toast._hideTimer = null;
  }, 3000);
}

// HEIC to JPEG conversion
async function convertHeicToJpeg (heicFile) {
  try {
    // Validate that this is actually a HEIC file
    if (
      !heicFile.name.toLowerCase().endsWith('.heic') &&
      !heicFile.name.toLowerCase().endsWith('.heif') &&
      heicFile.type !== 'image/heic' &&
      heicFile.type !== 'image/heif'
    ) {
      throw new Error('File is not a HEIC/HEIF format');
    }

    // Convert HEIC to JPEG blob using heic2any library
    const convertedBlob = await window.heic2any({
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
    throw new Error(
      'Failed to convert HEIC image. Please try a different format.'
    );
  }
}

// Show error state
function showErrorState (message) {
  // Hide loading and results, show error
  const resultsContent = document.getElementById('resultsContent');
  const errorState = document.getElementById('errorState');
  const errorMessage = document.getElementById('errorMessage');
  const resultsSection = document.getElementById('resultsSection');

  if (resultsContent) resultsContent.style.display = 'none';
  if (errorState) errorState.style.display = 'flex';
  if (errorMessage) errorMessage.textContent = message;
  if (resultsSection) resultsSection.style.display = 'block';
}

// Retry upload - clear images and go back to upload
function retryUpload () {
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
  syncUploadAreaVisibility();

  // Hide error and results, show upload section
  document.getElementById('errorState').style.display = 'none';
  document.getElementById('resultsSection').style.display = 'none';
  document.querySelector('.upload-section').style.display = 'block';

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Show success message
  showToast(
    'Ready to try again! Upload clearer images for better results.',
    'success'
  );
}

// Switch between description tabs (Preview/Code)
function switchDescriptionTab (tabName) {
  // Hide all tab contents
  const tabContents = document.querySelectorAll('.desc-tab-content');
  tabContents.forEach((content) => content.classList.remove('active'));

  // Remove active class from all tab buttons
  const tabButtons = document.querySelectorAll('.desc-tab-btn');
  tabButtons.forEach((btn) => btn.classList.remove('active'));

  // Show selected tab content
  const selectedContent = document.getElementById(
    `description${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`
  );
  if (selectedContent) {
    selectedContent.classList.add('active');
  }

  // Add active class to selected tab button
  const selectedButton = document.querySelector(`[data-desc-tab='${tabName}']`);
  if (selectedButton) {
    selectedButton.classList.add('active');
  }

  // Show/hide appropriate elements based on tab
  const previewElement = document.getElementById('descriptionPreviewContent');
  const textareaElement = document.getElementById('descriptionContent');

  if (tabName === 'preview') {
    // Show preview, hide textarea
    if (previewElement) previewElement.style.display = 'block';
    if (textareaElement) textareaElement.style.display = 'none';
  } else if (tabName === 'code') {
    // Show textarea for editing, hide preview
    if (previewElement) previewElement.style.display = 'none';
    if (textareaElement) textareaElement.style.display = 'block';
  }

  // Update copy button text based on active tab
  const copyBtnText = document.getElementById('copyBtnText');
  if (tabName === 'code') {
    copyBtnText.textContent = 'Copy Code';
  } else {
    copyBtnText.textContent = 'Copy';
  }
}

// Toggle description edit mode
function toggleDescriptionEdit () {
  const textarea = document.getElementById('descriptionContent');
  const editBtn = document.getElementById('editDescriptionBtn');
  const editBtnText = document.getElementById('editBtnText');
  const editIcon = editBtn.querySelector('i');

  if (textarea.readOnly) {
    // Enable edit mode
    textarea.readOnly = false;
    textarea.focus();
    editBtn.classList.add('editing');
    editBtnText.textContent = 'Done';
    editIcon.className = 'fas fa-check';
    showToast(
      'Description is now editable. Click "Done" when finished.',
      'info'
    );
  } else {
    // Disable edit mode
    textarea.readOnly = true;
    editBtn.classList.remove('editing');
    editBtnText.textContent = 'Edit';
    editIcon.className = 'fas fa-edit';
    showToast('Description saved and locked.', 'success');
  }
}

// Smart copy function that copies based on active tab
function copyDescriptionContent () {
  const activeTab = document.querySelector('.desc-tab-btn.active');
  const tabName = activeTab
    ? activeTab.getAttribute('data-desc-tab')
    : 'preview';

  let content = '';
  let type = '';

  if (tabName === 'code') {
    const codeElement = document.getElementById('descriptionCodeContent');
    content = codeElement ? codeElement.textContent : '';
    type = 'HTML code';
  } else {
    // Preview shows rendered HTML; the textarea still holds raw markdown (**bold**).
    const previewPane = document.getElementById('descriptionPreviewContent');
    const textarea = document.getElementById('descriptionContent');
    const fromPreview = previewPane?.innerText?.trim() || '';
    const fromSource = textarea?.value?.trim() || '';
    const raw = fromPreview.length > 0 ? fromPreview : fromSource;
    content = stripMarkdownToPlainText(raw);
    type = 'description';
  }

  if (content) {
    navigator.clipboard
      .writeText(content)
      .then(() => {
        showToast(
          `${
            type.charAt(0).toUpperCase() + type.slice(1)
          } copied to clipboard!`,
          'success'
        );
      })
      .catch((err) => {
        console.error('Failed to copy: ', err);
        showToast('Failed to copy to clipboard', 'error');
      });
  }
}

// Scroll indicator functionality removed for simplicity

// Show image tips
function showImageTips () {
  const tips = [
    '📸 Use good lighting - natural light works best',
    '🔍 Ensure the product is clearly visible and in focus',
    '📱 Take photos from multiple angles',
    '🎯 Make sure the product fills most of the frame',
    '✨ Avoid blurry or low-resolution images',
    '🌅 Use a clean, uncluttered background'
  ];

  const tipsText = tips.join('\n\n');
  showToast(`Image Tips:\n${tipsText}`, 'info');

  // For better UX, show a more detailed modal or expand the tips
  setTimeout(() => {
    alert(`📸 Image Tips for Better Results:\n\n${tips.join('\n\n')}`);
  }, 1000);
}

// Create new listing - reset everything
function createNewListing () {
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
  syncUploadAreaVisibility();

  // Show upload section and hide results
  document.querySelector('.upload-section').style.display = 'block';
  document.getElementById('resultsSection').style.display = 'none';

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Show success message
  showToast('Ready to create a new listing!', 'success');
}

// Theme management
function initializeTheme () {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme () {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';

  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);

  // Show theme change notification
  showToast(`Switched to ${newTheme} mode`, 'success');
}

// Progress indicator functions
function startProgressIndicator () {
  const progressBar = document.querySelector('.progress-fill');
  if (!progressBar) return;

  let progress = 0;
  progressInterval = setInterval(() => {
    progress += Math.random() * 10; // Random progress increment
    if (progress > 90) progress = 90; // Don't complete until actual completion
    progressBar.style.width = `${progress}%`;
  }, 500);
}

function stopProgressIndicator () {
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

function toggleAdditionalNotes () {
  const section = document.getElementById('additionalNotesSection');
  const btn = document.getElementById('notesSectionToggle');
  if (!section || !btn) return;
  section.classList.toggle('is-notes-collapsed');
  const collapsed = section.classList.contains('is-notes-collapsed');
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
}

// Toggle function for historic sales data
function toggleHistoricData () {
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
function switchTab (tab) {
  // Prevent switching to disabled tabs
  if (tab === 'ecommerce' || tab === 'autos') {
    console.log(`Tab '${tab}' is currently disabled`);
    return;
  }

  currentTab = tab;

  // Save selected tab to localStorage
  localStorage.setItem('selectedTab', tab);

  updateTabButtons();

  // Update UI based on tab
  updateUIForTab(tab);
}

// Clear all content when switching tabs
function clearTabContent () {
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
  const uploadSection = document.querySelector('.upload-section');
  const resultsSection = document.getElementById('resultsSection');
  if (uploadSection) uploadSection.style.display = 'block';
  if (resultsSection) resultsSection.style.display = 'none';

  // Hide image preview section
  const imagePreviewSection = document.getElementById('imagePreviewSection');
  if (imagePreviewSection) {
    imagePreviewSection.style.display = 'none';
  }

  // Hide additional notes section
  const additionalNotesSection = document.getElementById('additionalNotesSection');
  if (additionalNotesSection) {
    additionalNotesSection.style.display = 'none';
    additionalNotesSection.classList.add('is-notes-collapsed');
    const notesToggle = document.getElementById('notesSectionToggle');
    if (notesToggle) notesToggle.setAttribute('aria-expanded', 'false');
  }

  // Clear additional notes
  const additionalNotes = document.getElementById('additionalNotes');
  if (additionalNotes) {
    additionalNotes.value = '';
  }

  // Reset character count
  const charCount = document.getElementById('charCount');
  if (charCount) {
    charCount.textContent = '0/1000 characters';
    charCount.style.color = 'var(--text-muted)';
  }

  setAiModelValue('auto', { closeList: true });
  updateModelSelectorForTab();

  const modelSelectorSection = document.getElementById('modelSelectorSection');
  if (modelSelectorSection) {
    modelSelectorSection.style.display = 'none';
  }
  const auctionPlatformSection = document.getElementById('auctionPlatformSection');
  if (auctionPlatformSection) {
    auctionPlatformSection.style.display = 'none';
  }

  syncAuctionPlatformSectionVisibility();
  syncUploadAreaVisibility();
}

// Update model selector based on current tab (Claude rows always available; same as prior native select behavior)
function updateModelSelectorForTab () {
  document.querySelectorAll('.model-select-option-claude').forEach((el) => {
    el.style.display = '';
  });
}

// Update UI elements based on current tab
function updateUIForTab (tab) {
  const uploadTitle = document.getElementById('uploadTitle');
  const uploadSubtitle = document.getElementById('uploadSubtitle');

  // Always clear content when switching tabs
  clearTabContent();

  if (tab === 'ecommerce') {
    // Update upload section text for ecommerce
    if (uploadTitle) uploadTitle.textContent = 'Upload Product Images';
    if (uploadSubtitle) {
      uploadSubtitle.textContent =
        'Upload your product photos to generate optimized ecommerce listings with competitive pricing and compelling descriptions.';
    }

    // Update pricing section for ecommerce
    if (ecommerceProcessor && ecommerceProcessor.updateUI) {
      ecommerceProcessor.updateUI();
    }
  } else if (tab === 'auction') {
    // Update upload section text for auction
    if (uploadTitle) uploadTitle.textContent = 'Upload Product Images';
    if (uploadSubtitle) {
      uploadSubtitle.textContent =
        'Drag and drop product photos to get started. We support JPG, PNG, and HEIC. Your uploads are private and secure.';
    }

    // Update pricing section for auction
    if (auctionProcessor && auctionProcessor.updateUI) {
      auctionProcessor.updateUI();
    }
  } else if (tab === 'health') {
    // Update upload section text for health/pharmaceutical
    if (uploadTitle) uploadTitle.textContent = 'Upload Medication Images';
    if (uploadSubtitle) {
      uploadSubtitle.textContent =
        'Upload medication packaging photos to generate accurate pharmaceutical listings with proper dosage, ingredients, and safety information.';
    }

    // Update pricing section for health (use ecommerce processor for now)
    if (ecommerceProcessor && ecommerceProcessor.updateUI) {
      ecommerceProcessor.updateUI();
    }
  } else if (tab === 'autos') {
    // Show coming soon message for autos
    showToast('Autos functionality coming soon!', 'info');

    // Update upload section text for autos (future)
    if (uploadTitle) uploadTitle.textContent = 'Upload Vehicle Images';
    if (uploadSubtitle) {
      uploadSubtitle.textContent =
        'Upload vehicle photos to generate automotive listings with market valuations and detailed specifications.';
    }

    // Update pricing section for autos
    if (autosProcessor && autosProcessor.updateUI) {
      autosProcessor.updateUI();
    }
  }

  syncAuctionPlatformSectionVisibility();
}

// Legacy pricing functions removed - now handled by processors

// Hide results section
function hideResults () {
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

// Currency handling functions
async function refreshRates () {
  await currencyService.refreshRates();
}

function formatPrice (price, currency = currentCurrency) {
  return currencyService.formatPrice(price, currency);
}

function convertPrice (
  price,
  fromCurrency = 'CAD',
  toCurrency = currentCurrency
) {
  return currencyService.convertPrice(price, fromCurrency, toCurrency);
}

// Navigation functionality (removed back button)

// Download result functionality
function downloadResult () {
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
    if (auctionProcessor && auctionProcessor.getDownloadContent) {
      pricingSection = auctionProcessor.getDownloadContent();
    }
  } else if (currentTab === 'ecommerce') {
    if (ecommerceProcessor && ecommerceProcessor.getDownloadContent) {
      pricingSection = ecommerceProcessor.getDownloadContent();
    }
  } else if (currentTab === 'autos') {
    if (autosProcessor && autosProcessor.getDownloadContent) {
      pricingSection = autosProcessor.getDownloadContent();
    }
  } else if (currentTab === 'health') {
    // Health tab uses ecommerce processor for download content
    if (ecommerceProcessor && ecommerceProcessor.getDownloadContent) {
      pricingSection = ecommerceProcessor.getDownloadContent();
    }
  }

  // Add currency information
  const currencyInfo = `Currency: ${
    currentCurrency === 'CAD' ? 'Canadian Dollar (CAD)' : 'Nigerian Naira (NGN)'
  }`;

  const content = `Title: ${
    document.getElementById('titleContent')?.textContent || 'N/A'
  }

Pricing:
${pricingSection}

${currencyInfo}

Description:
${document.getElementById('descriptionContent')?.innerHTML || 'N/A'}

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
