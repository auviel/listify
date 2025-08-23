#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Read environment variables
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const APP_ENV = process.env.APP_ENV || 'development';
const API_BASE_URL = process.env.API_BASE_URL || 'https://api.openai.com/v1';

// Configuration object
const config = {
    maxImages: 10,
    maxFileSize: 20 * 1024 * 1024, // 20MB
    supportedFormats: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    openaiModel: 'gpt-4o',
    maxTokens: 2000,
    temperature: 0.7
};

// Generate config.js content
const configContent = `// Auto-generated configuration file
// Generated on: ${new Date().toISOString()}
// Environment: ${APP_ENV}

window.OPENAI_API_KEY = '${OPENAI_API_KEY}';
window.APP_ENV = '${APP_ENV}';
window.API_BASE_URL = '${API_BASE_URL}';

window.APP_CONFIG = ${JSON.stringify(config, null, 2)};
`;

// Write config file
const configPath = path.join(__dirname, 'config.js');
fs.writeFileSync(configPath, configContent);

console.log('✅ Configuration file generated successfully!');
console.log(`📁 Environment: ${APP_ENV}`);
console.log(`🔑 API Key: ${OPENAI_API_KEY ? 'Set' : 'Not set'}`);
console.log(`🌐 API Base URL: ${API_BASE_URL}`);
