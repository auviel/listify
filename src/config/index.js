const path = require('path');
require('dotenv').config({ path: ['.env.local', '.env'] });

const config = {
  // Server Configuration
  server: {
    port: process.env.PORT || 3000,
    env: process.env.NODE_ENV || 'development',
    timeout: 180000 // 3 minutes
  },

  // OpenAI Configuration
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS) || 2500,
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE) || 0.7,
    timeout: 120000, // 2 minutes
    maxRetries: 3
  },

  // Claude Configuration
  claude: {
    apiKey: process.env.CLAUDE_API_KEY,
    model: process.env.CLAUDE_MODEL || 'claude-3-5-haiku-20241022', // Correct model name from docs
    maxTokens: parseInt(process.env.CLAUDE_MAX_TOKENS) || 2000,
    timeout: 120000, // 2 minutes
    maxRetries: 3
  },

  // File Upload Configuration
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 50 * 1024 * 1024, // 50MB
    maxFiles: parseInt(process.env.MAX_FILES) || 10,
    allowedTypes: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
      'image/heic',
      'image/heif'
    ],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif']
  },

  // Vercel Blob Storage
  blob: {
    token: process.env.BLOB_READ_WRITE_TOKEN,
    enabled: !!process.env.BLOB_READ_WRITE_TOKEN
  },

  // Rate Limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX) || 10,
    message: 'Too many requests from this IP, please try again later.'
  },

  // Currency Configuration
  currency: {
    default: process.env.DEFAULT_CURRENCY || 'CAD',
    supported: ['CAD', 'NGN'],
    apiUrl: 'https://api.exchangerate-api.com/v4/latest/CAD',
    refreshInterval: 30 * 60 * 1000 // 30 minutes
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'combined'
  },

  // CORS Configuration
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true
  },

  // Paths
  paths: {
    public: path.join(__dirname, '../../public'),
    uploads: path.join(__dirname, '../../uploads'),
    temp: path.join(__dirname, '../../temp')
  }
};

// Validation
const validateConfig = () => {
  const required = ['OPENAI_API_KEY'];
  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    // console.warn(`⚠️  Missing required environment variables: ${missing.join(', ')}`);
  }

  if (!config.openai.apiKey) {
    // console.warn('⚠️  OpenAI API key not configured');
  }

  if (!config.blob.token) {
    // console.warn('⚠️  Vercel Blob Storage not configured - using fallback compression');
  }
};

// Initialize validation
validateConfig();

module.exports = config;
