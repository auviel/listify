/* eslint-disable no-console */
const config = require('../config');

/**
 * Centralized Logging System
 * Provides consistent logging across the application
 */
class Logger {
  /**
   * Log info messages
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static info (message, ...args) {
    if (this.shouldLog('info')) {
      console.log(`[INFO] ${new Date().toISOString()} - ${message}`, ...args);
    }
  }

  /**
   * Log error messages
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static error (message, ...args) {
    console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, ...args);
  }

  /**
   * Log debug messages
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static debug (message, ...args) {
    if (this.shouldLog('debug')) {
      console.log(`[DEBUG] ${new Date().toISOString()} - ${message}`, ...args);
    }
  }

  /**
   * Log warning messages
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static warn (message, ...args) {
    if (this.shouldLog('warn')) {
      console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, ...args);
    }
  }

  /**
   * Log success messages
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static success (message, ...args) {
    if (this.shouldLog('info')) {
      console.log(`[SUCCESS] ${new Date().toISOString()} - ${message}`, ...args);
    }
  }

  /**
   * Check if we should log based on log level
   * @param {string} level - Log level to check
   * @returns {boolean} Whether to log
   */
  static shouldLog (level) {
    const levels = {
      error: 0,
      warn: 1,
      info: 2,
      debug: 3
    };

    const currentLevel = levels[config.logging.level] || levels.info;
    const requestedLevel = levels[level] || levels.info;

    return requestedLevel <= currentLevel;
  }

  /**
   * Log with custom prefix
   * @param {string} prefix - Custom prefix
   * @param {string} message - Log message
   * @param {...any} args - Additional arguments
   */
  static custom (prefix, message, ...args) {
    if (this.shouldLog('info')) {
      console.log(`[${prefix.toUpperCase()}] ${new Date().toISOString()} - ${message}`, ...args);
    }
  }

  /**
   * Log API requests
   * @param {string} method - HTTP method
   * @param {string} path - Request path
   * @param {number} statusCode - Response status code
   * @param {number} duration - Request duration in ms
   */
  static api (method, path, statusCode, duration) {
    const statusColor = statusCode >= 400 ? '🔴' : statusCode >= 300 ? '🟡' : '🟢';
    this.info(`${statusColor} ${method} ${path} - ${statusCode} - ${duration}ms`);
  }

  /**
   * Log AI service operations
   * @param {string} service - AI service name
   * @param {string} operation - Operation being performed
   * @param {string} details - Additional details
   */
  static ai (service, operation, details = '') {
    this.custom('AI', `${service}: ${operation}${details ? ` - ${details}` : ''}`);
  }
}

module.exports = Logger;
