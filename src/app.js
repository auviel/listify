const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const ErrorHandler = require('./middleware/errorHandler');

/**
 * Express Application Setup
 */
class App {
  constructor () {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  /**
   * Setup middleware
   */
  setupMiddleware () {
    // CORS configuration
    this.app.use(cors({
      origin: config.cors.origin,
      credentials: config.cors.credentials
    }));

    // Body parsing middleware
    this.app.use(express.json({
      limit: '50mb',
      verify: (req, res, buf) => {
        req.rawBody = buf;
      }
    }));
    this.app.use(express.urlencoded({
      limit: '50mb',
      extended: true
    }));

    // Request timeout middleware
    this.app.use((req, res, next) => {
      req.setTimeout(config.server.timeout);
      res.setTimeout(config.server.timeout);
      next();
    });

    // Request logging middleware
    this.app.use((req, res, next) => {
      res.on('finish', () => {
        // const start = Date.now();
        // const duration = Date.now() - start;
        // console.log(`${req.method} ${req.path} - ${res.statusCode} - ${duration}ms`);
      });
      next();
    });
  }

  /**
   * Setup routes
   */
  setupRoutes () {
    // API routes
    this.app.use('/api', require('./routes/api'));

    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        environment: config.server.env
      });
    });

    // Serve landing page at root
    this.app.get('/', (req, res) => {
      res.sendFile(path.join(config.paths.public, 'landing.html'));
    });

    // Serve main application at /app
    this.app.get('/app', (req, res) => {
      res.sendFile(path.join(config.paths.public, 'index.html'));
    });

    // Static file serving (after specific routes)
    this.app.use(express.static(config.paths.public));

    // Serve static files with proper headers
    this.app.use('/static', express.static(config.paths.public, {
      setHeaders: (res, path) => {
        if (path.endsWith('.js')) {
          res.setHeader('Content-Type', 'application/javascript');
        } else if (path.endsWith('.css')) {
          res.setHeader('Content-Type', 'text/css');
        }
      }
    }));

    // Catch-all handler for SPA routing
    this.app.get('*', (req, res) => {
      // Serve app for /app routes
      if (req.path.startsWith('/app')) {
        res.sendFile(path.join(config.paths.public, 'index.html'));
      }
      // Serve 404 for API routes
      else if (req.path.startsWith('/api')) {
        ErrorHandler.handleNotFound(req, res);
      }
      // For all other routes, serve 404 (landing page is handled by specific route)
      else {
        ErrorHandler.handleNotFound(req, res);
      }
    });
  }

  /**
   * Setup error handling
   */
  setupErrorHandling () {
    // 404 handler
    this.app.use(ErrorHandler.handleNotFound);

    // Global error handler
    this.app.use(ErrorHandler.handle);
  }

  /**
   * Get Express app instance
   * @returns {Express} Express application
   */
  getApp () {
    return this.app;
  }

  /**
   * Start the server
   * @param {number} port - Port to listen on
   */
  start (port = config.server.port) {
    return new Promise((resolve, reject) => {
      try {
        const server = this.app.listen(port, () => {
          // console.log(`🚀 Auviel Upload Tool server running on port ${port}`);
          // console.log(`📁 Environment: ${config.server.env}`);
          // console.log(`🔑 OpenAI API: ${config.openai.apiKey ? 'Configured' : 'Not configured'}`);
          // console.log(`📦 Blob Storage: ${config.blob.enabled ? 'Enabled' : 'Disabled'}`);

          if (config.openai.apiKey) {
            // console.log(`🔑 API Key starts with: ${config.openai.apiKey.substring(0, 7)}...`);
          }

          resolve(server);
        });

        server.on('error', (error) => {
          // console.error('Server error:', error);
          reject(error);
        });
      } catch (error) {
        // console.error('Failed to start server:', error);
        reject(error);
      }
    });
  }
}

module.exports = App;
