#!/usr/bin/env node

const App = require('./app');
const config = require('./config');

/**
 * Server Entry Point
 */
async function startServer () {
  try {
    // console.log('🚀 Starting Auviel Upload Tool...');
    // console.log(`📁 Environment: ${config.server.env}`);
    // console.log(`🔧 Node.js version: ${process.version}`);
    // Create and start the application
    const app = new App();
    const server = await app.start(config.server.port);
    // Graceful shutdown handling
    const gracefulShutdown = (signal) => {
      // console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
      server.close((err) => {
        if (err) {
          // console.error('❌ Error during server shutdown:', err);
          process.exit(1);
        }
        // console.log('✅ Server closed successfully');
        process.exit(0);
      });

      // Force close after 10 seconds
      setTimeout(() => {
        // console.error('⚠️ Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    // Handle shutdown signals
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      // console.error('💥 Uncaught Exception:', error);
      if (error) {
        gracefulShutdown('uncaughtException');
      }
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      // console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('unhandledRejection');
    });
  } catch (error) {
    // console.error('💥 Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
if (require.main === module) {
  startServer();
}

module.exports = { startServer };
