#!/usr/bin/env node

const App = require('./app');
const config = require('./config');
const Logger = require('./utils/logger');

/**
 * Server Entry Point
 */
async function startServer () {
  try {
    Logger.info('🚀 Starting Auviel Upload Tool...');
    Logger.info(`📁 Environment: ${config.server.env}`);
    Logger.info(`🔧 Node.js version: ${process.version}`);

    // Create and start the application
    const app = new App();
    const server = await app.start(config.server.port);
    // Graceful shutdown handling
    const gracefulShutdown = (signal) => {
      Logger.warn(`🛑 Received ${signal}. Starting graceful shutdown...`);
      server.close((err) => {
        if (err) {
          Logger.error('❌ Error during server shutdown:', err);
          process.exit(1);
        }
        Logger.success('✅ Server closed successfully');
        process.exit(0);
      });

      // Force close after 10 seconds
      setTimeout(() => {
        Logger.error('⚠️ Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      Logger.error('💥 Uncaught Exception:', error);
      if (error) {
        gracefulShutdown('uncaughtException');
      }
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      Logger.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('unhandledRejection');
    });
  } catch (error) {
    Logger.error('💥 Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
if (require.main === module) {
  startServer();
}

module.exports = { startServer };
