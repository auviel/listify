/**
 * Application Constants
 * Centralized constants for the Listify application
 */

module.exports = {
  // HTTP Status Codes
  HTTP_STATUS: {
    OK: 200,
    CREATED: 201,
    ACCEPTED: 202,
    NO_CONTENT: 204,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    METHOD_NOT_ALLOWED: 405,
    CONFLICT: 409,
    UNPROCESSABLE_ENTITY: 422,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER_ERROR: 500,
    BAD_GATEWAY: 502,
    SERVICE_UNAVAILABLE: 503,
    GATEWAY_TIMEOUT: 504
  },

  // Business Types
  BUSINESS_TYPES: {
    AUCTION: 'auction',
    ECOMMERCE: 'ecommerce',
    AUTOS: 'autos'
  },

  // AI Models
  AI_MODELS: {
    GPT_4O: 'gpt-4o',
    GPT_4O_MINI: 'gpt-4o-mini',
    GPT_5_MINI: 'gpt-5-mini',
    CLAUDE_3_5_HAIKU: 'claude-3-5-haiku-20241022',
    CLAUDE_3_5_SONNET: 'claude-3-5-sonnet-20241022',
    CLAUDE_3_5_OPUS: 'claude-3-5-opus-20241022'
  },

  // AI Service Providers
  AI_PROVIDERS: {
    OPENAI: 'openai',
    CLAUDE: 'claude'
  },

  // File Upload Constants
  UPLOAD: {
    MAX_FILE_SIZE: 20 * 1024 * 1024, // 20MB
    MAX_FILES: 10,
    ALLOWED_IMAGE_TYPES: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/heic',
      'image/heif'
    ],
    ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif']
  },

  // API Response Messages
  MESSAGES: {
    SUCCESS: {
      LISTING_GENERATED: 'Listing generated successfully',
      HEALTH_CHECK: 'Service is healthy',
      FILE_UPLOADED: 'File uploaded successfully'
    },
    ERROR: {
      INVALID_FILE_TYPE: 'Invalid file type. Please upload an image.',
      FILE_TOO_LARGE: 'File size exceeds maximum limit.',
      TOO_MANY_FILES: 'Too many files uploaded.',
      AI_SERVICE_ERROR: 'AI service error occurred',
      INVALID_BUSINESS_TYPE: 'Invalid business type specified',
      MISSING_REQUIRED_FIELDS: 'Missing required fields',
      RATE_LIMIT_EXCEEDED: 'Rate limit exceeded. Please try again later.',
      API_QUOTA_EXCEEDED: 'API quota exceeded. Please try again later.',
      INVALID_API_KEY: 'Invalid API key configuration',
      REQUEST_TIMEOUT: 'Request timeout. Please try with fewer or smaller images.',
      INTERNAL_ERROR: 'Internal server error occurred'
    }
  },

  // Default Values
  DEFAULTS: {
    BUSINESS_TYPE: 'auction',
    AI_MODEL: 'gpt-4o-mini',
    MAX_TOKENS: 2500,
    TEMPERATURE: 0.7,
    TIMEOUT: 120000, // 2 minutes
    MAX_RETRIES: 3
  },

  // Environment Variables
  ENV_VARS: {
    REQUIRED: [
      'OPENAI_API_KEY'
    ],
    OPTIONAL: [
      'CLAUDE_API_KEY',
      'CLAUDE_AUTO_UPGRADE_MODEL',
      'BLOB_READ_WRITE_TOKEN',
      'PORT',
      'NODE_ENV',
      'LOG_LEVEL',
      'RATE_LIMIT_MAX'
    ]
  },

  // Log Levels
  LOG_LEVELS: {
    ERROR: 'error',
    WARN: 'warn',
    INFO: 'info',
    DEBUG: 'debug'
  },

  // Rate Limiting
  RATE_LIMIT: {
    WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    DEFAULT_MAX: 10
  },

  // Currency Support
  CURRENCY: {
    DEFAULT: 'CAD',
    SUPPORTED: ['CAD', 'NGN'],
    API_URL: 'https://api.exchangerate-api.com/v4/latest/CAD',
    REFRESH_INTERVAL: 30 * 60 * 1000 // 30 minutes
  },

  // Generic Response Patterns (for AI response validation)
  GENERIC_PATTERNS: [
    'Brand Product',
    'Premium Product',
    'Quality Accessories',
    'Standard Pack',
    'Discover Reliable Performance',
    'Elevate your',
    'high-quality accessory',
    'general consumers',
    'quality materials'
  ],

  // Refusal Response Patterns
  REFUSAL_PATTERNS: [
    'i can\'t assist',
    'i\'m sorry',
    'i cannot help',
    'i\'m not able to',
    'i can\'t help',
    'i cannot assist',
    'i\'m unable to',
    'i can\'t provide',
    'i cannot provide'
  ],

  // Fallback Data Patterns
  FALLBACK_PATTERNS: {
    TITLES: [
      'Product Title',
      'Product',
      'Premium Product',
      'Vintage Item',
      'Vehicle'
    ],
    DESCRIPTIONS: [
      'Product description will be generated here.',
      'Auction description will be generated here.',
      'Automotive description will be generated here.'
    ]
  }
};
