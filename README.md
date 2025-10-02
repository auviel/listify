# Auviel Upload Tool - GGA v1.0.4
<!-- Test branch commit -->

A secure, production-ready web application designed to help sellers on marketplaces like eBay, Etsy, or Shopify quickly generate SEO-optimized product listings using OpenAI's API and image recognition.

## 🚀 Features

### 🖼 Image Upload Interface
- Upload single or multiple product photos directly through the browser
- **HEIC/HEIF Support**: Automatic conversion from iPhone photos to JPEG
- Drag and drop functionality
- Image preview with remove capability
- Support for up to 10 images
- Server-side validation and processing
- Supports JPG, PNG, GIF, WebP, HEIC, HEIF formats

### 🤖 OpenAI-Powered Product Analysis
Uses AI to intelligently:
- Identify product type, material, motif, and cultural relevance
- Research historic sales data and comparable market prices
- Recommend data-driven starting bid, reserve price, and Buy It Now value
- Generate an SEO-optimized title, focus keyword, and meta description
- Write a 600+ word listing with product features, symbolic value, and formatting
- Create 15 long-tail & short-tail product tags
- Embed auction timing logic (10-day duration, 3hr relisting)

### 📈 SEO-Driven Content
Listings follow best practices from Yoast, Etsy SEO, and Google keyword principles:
- Keyword density optimization
- Natural language readability
- Emotional marketing language
- HTML/Markdown support for export

### 📊 Market Analysis & Historic Data
Advanced pricing strategy based on real market research:
- Historic sales data from major auction platforms
- Comparable item analysis and pricing trends
- Market-driven reserve and buy-now pricing
- Seasonal and platform-specific pricing insights

### 🎨 Modern UI/UX
- Clean, modern glass morphism design
- iOS 26-style aesthetics
- FAANG-level user experience
- Responsive design for all devices
- Smooth animations and transitions

### 🔐 Security & Performance
- **Secure API handling** - API keys never exposed to client
- **Rate limiting** - Prevents API abuse and controls costs
- **File validation** - Server-side image processing
- **Error handling** - Comprehensive error management
- **Usage tracking** - Monitor API consumption

## 🛠 Setup Instructions

### Prerequisites
- Node.js 14+ and npm
- OpenAI API key with GPT-4o access

### Installation

1. **Clone and install dependencies**
   ```bash
   git clone <repository-url>
   cd upload-tool
   npm install
   ```

2. **Set up environment variables**
   ```bash
   # Option A: Use .env file
   cp env.example .env
   
   # Option B: Use .env.local (recommended for local development)
   cp env.example .env.local
   
   # Edit the file with your OpenAI API key
   OPENAI_API_KEY=your-actual-api-key-here
   NODE_ENV=development
   PORT=3000
   ```

3. **Start the application**
   ```bash
   # Development mode (with auto-restart)
   npm run dev
   
   # Production mode
   npm start
   ```

4. **Access the application**
   - Open your browser and go to `http://localhost:3000`
   - The application is now running with secure backend processing

## 📖 Usage Guide

### Step 1: Upload Images
1. Click the upload area or drag and drop product images
2. Supported formats: JPG, PNG, GIF, WebP
3. Maximum 10 images per session
4. Remove unwanted images using the X button

### Step 2: Generate Listing
1. Click "Generate Listing" button
2. Wait for AI analysis (typically 10-30 seconds)
3. Review the generated content

### Step 3: Copy Content
1. Use the copy buttons next to each section
2. Content is automatically formatted for marketplace use
3. Toast notifications confirm successful copying

## 🎯 Generated Content Sections

### Title
- SEO-optimized with focus keyword at the start
- Maximum 60 characters
- Includes power words and sentiment

### Meta Description
- Summarizes product with key appeal points
- Maximum 155 characters
- Includes focus keyword

### Focus Keyword
- 3-5 words representing buyer intent
- Optimized for search algorithms

### Pricing Strategy
- **Starting Bid**: Data-driven competitive entry point
- **Reserve Price**: 15-25% below market value to attract bidders
- **Buy Now Price**: 20-30% above recent comparable sales for immediate profit

### Historic Sales Data
- **Market Research**: Recent comparable sales from eBay, Heritage Auctions, LiveAuctioneers
- **Pricing Trends**: Seasonal and platform-specific insights
- **Rarity Factors**: Condition, scarcity, and cultural significance analysis

### Product Description
- 600+ words of detailed content
- H2 headings for structure including new Market Analysis section
- Keyword density > 1%
- Bullet points and formatting
- Cultural/symbolic value included
- Market insights and pricing rationale

### Product Tags
- 15 maximum tags
- Mix of short and long-tail keywords
- Collector terms and aesthetic styles

### Image Alt Text
- SEO-optimized image descriptions
- Includes focus keyword

## 🔧 Technical Details

### OpenAI Integration
- Uses GPT-4 Vision model for image analysis
- Processes multiple images simultaneously
- Structured prompt engineering for consistent output
- Error handling and retry logic

### Backend Technologies
- **Node.js** - Server runtime
- **Express.js** - Web framework
- **Multer** - File upload handling
- **OpenAI SDK** - Official OpenAI API client
- **CORS** - Cross-origin resource sharing
- **Rate Limiting** - API abuse prevention

### Frontend Technologies
- Vanilla JavaScript (no frameworks)
- Modern CSS with glass morphism effects
- Responsive design with CSS Grid and Flexbox
- Progressive Web App features

### Browser Compatibility
- Chrome 80+
- Firefox 75+
- Safari 13+
- Edge 80+

## 🎨 Design System

### Color Palette
- **Primary**: #010101 (Deep Black)
- **Background**: Gradient from #010101 to #1a1a1a
- **Glass Effect**: rgba(255, 255, 255, 0.05) with backdrop-filter
- **Text**: #ffffff with various opacity levels

### Typography
- **Font Family**: Inter (Google Fonts)
- **Weights**: 300, 400, 500, 600, 700
- **Fallbacks**: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto

### Components
- Glass morphism cards with backdrop-filter
- Smooth hover animations
- Toast notifications
- Loading spinners
- Copy-to-clipboard functionality

## 🔒 Security & Privacy

### Data Handling
- Images are processed on the server before API calls
- No images stored permanently on servers
- OpenAI API calls are made securely from the backend
- API key stored securely in environment variables
- Rate limiting prevents API abuse

### Best Practices
- Use HTTPS in production
- Implement rate limiting for API calls
- Monitor API usage and costs
- Regular security updates

## 🚀 Deployment

### Deployment Options

**Platform as a Service (PaaS):**
- **Heroku**: Easy deployment with Git integration
- **Railway**: Simple Node.js deployment
- **Render**: Free tier available
- **Vercel**: Serverless deployment

**Cloud Providers:**
- **AWS EC2**: Full control over server
- **Google Cloud Run**: Containerized deployment
- **DigitalOcean App Platform**: Managed Node.js hosting
- **Azure App Service**: Microsoft cloud hosting

**Self-Hosted:**
- **Docker**: Containerized deployment
- **PM2**: Process manager for Node.js
- **Nginx**: Reverse proxy and static file serving

### Environment Variables

The application uses environment variables for secure configuration:

**Required Variables:**
- `OPENAI_API_KEY`: Your OpenAI API key with GPT-4o access

**Optional Variables:**
- `NODE_ENV`: Environment (development/production)
- `PORT`: Server port (default: 3000)

**Example .env file:**
```bash
OPENAI_API_KEY=sk-your-api-key-here
NODE_ENV=development
PORT=3000
```

**Production Deployment:**
```bash
# Set environment variables
export OPENAI_API_KEY="sk-your-api-key-here"
export NODE_ENV="production"
export PORT=8080

# Start the application
npm start
```

## 📊 Performance Optimization

### Image Processing
- Automatic image compression
- Base64 encoding for API calls
- Lazy loading for image previews
- Memory management for large files

### API Optimization
- Batch processing for multiple images
- Request caching where appropriate
- Error retry with exponential backoff
- Loading states for better UX

## 🤝 Contributing

### Development Setup
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

### Code Style
- Use consistent indentation (2 spaces)
- Follow JavaScript ES6+ standards
- Comment complex functions
- Maintain responsive design principles

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

### Common Issues

**API Key Not Working**
- Ensure you have GPT-4 Vision access
- Check API key format and validity
- Verify account has sufficient credits

**Images Not Uploading**
- Check file format compatibility
- Ensure files are under 20MB each
- Clear browser cache if needed

**Slow Generation**
- Reduce number of images
- Check internet connection
- Monitor OpenAI API status

### Getting Help
- Check the browser console for error messages
- Review OpenAI API documentation
- Contact support with specific error details

## 🔄 Version History

### v1.0.8 (Current)
- **Smart Pricing Restructuring**: Intelligent auction pricing with dynamic gaps
- **Ebay Compliance**: Guaranteed 30% minimum gap between starting bid and buy now
- **Data-Driven Pricing**: Uses comprehensive historic sales data for accurate pricing
- **Collapsible UI**: Historic sales data section is now collapsible for cleaner interface
- **Value-Based Gaps**: Higher value items get tighter, more achievable pricing gaps
- **Hybrid Data Quality**: Smart assessment of historic sales data quality
- **Always-Apply Logic**: Every item gets optimized pricing structure automatically

### v1.0.7
- **Vercel Blob Storage Integration**: Complete solution for large image handling
- **Eliminated Payload Limits**: Images uploaded to Vercel Blob Storage, URLs sent to OpenAI
- **Graceful Fallback System**: Automatic compression when blob storage unavailable
- **Zero 413 Errors**: Complete elimination of Content Too Large errors
- **Any Image Size Support**: No restrictions on image file sizes
- **Production Ready**: Seamless deployment with BLOB_READ_WRITE_TOKEN configuration

### v1.0.6
- **Production Deployment Fix**: Resolved 413 Content Too Large errors on production domain
- **Image Compression**: Automatic image compression using Sharp to reduce payload size by 60-80%
- **Vercel Optimization**: Updated Vercel configuration with increased lambda size limits
- **Enhanced Error Handling**: Better handling of non-JSON responses and large image uploads
- **Performance Improvements**: Faster image processing with optimized compression settings
- **Production Reliability**: Consistent performance between localhost and production deployment

### v1.0.5
- **Image Format Compatibility**: Fixed OpenAI API compatibility issues with image formats
- **Enhanced File Validation**: Comprehensive image format validation and conversion
- **Automatic Format Conversion**: Converts unsupported formats to OpenAI-compatible formats
- **Better Error Handling**: Clear error messages for unsupported image formats
- **HEIC/HEIF Support**: Automatic conversion of iPhone images to JPEG format
- **Improved Reliability**: Reduced image processing failures and API errors

### v1.0.4
- **Historic Sales Data Integration**: AI now researches and includes comparable sales data
- **Enhanced Pricing Strategy**: Data-driven pricing based on market research
- **Market Analysis Section**: New section in product descriptions with pricing insights
- **Improved Accuracy**: Pricing now considers recent auction results and market trends
- **Platform Research**: Includes data from eBay, Heritage Auctions, LiveAuctioneers

### v1.0.2
- Enhanced glass morphism design
- Improved image processing
- Better error handling
- Mobile responsiveness improvements

### v1.0.1
- Initial release
- Basic image upload functionality
- OpenAI integration
- Copy-to-clipboard features

---

**Built with ❤️ for marketplace sellers**
