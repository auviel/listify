const App = require('./src/app');
const config = require('./src/config');

/**
 * Vercel-compatible server entry point
 */
let appInstance = null;

async function createApp() {
  if (!appInstance) {
    appInstance = new App();
    await appInstance.start(process.env.PORT || 3000);
  }
  return appInstance.getApp();
}

// Export the handler function for Vercel
module.exports = async (req, res) => {
  try {
    const app = await createApp();
    return app(req, res);
  } catch (error) {
    console.error('Server error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to start application'
    });
  }
};
