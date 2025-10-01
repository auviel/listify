# Auviel Upload Tool - Architecture Documentation

## Project Structure

This project follows modern Node.js/Express best practices with a clean separation of concerns and organized folder structure.

```
upload-gga/
├── src/                          # Backend source code
│   ├── config/                   # Configuration management
│   │   └── index.js             # Centralized configuration
│   ├── controllers/              # Request handlers
│   │   └── listingController.js # Product listing controller
│   ├── middleware/               # Custom middleware
│   │   ├── errorHandler.js      # Centralized error handling
│   │   └── validation.js        # Input validation middleware
│   ├── routes/                   # API routes
│   │   └── api.js               # API route definitions
│   ├── services/                 # Business logic services
│   │   ├── openaiService.js     # OpenAI API integration
│   │   └── imageService.js      # Image processing service
│   ├── utils/                    # Utility functions
│   ├── app.js                   # Express application setup
│   └── server.js                # Server entry point
├── public/                       # Frontend assets
│   ├── css/                     # Stylesheets
│   │   ├── components/          # Component-specific styles
│   │   └── layouts/             # Layout styles
│   ├── js/                      # JavaScript files
│   │   ├── components/          # UI components
│   │   │   ├── auction-processor.js
│   │   │   ├── ecommerce-processor.js
│   │   │   └── autos-processor.js
│   │   ├── services/            # Frontend services
│   │   │   ├── apiService.js    # API communication
│   │   │   └── currencyService.js # Currency handling
│   │   ├── utils/               # Utility functions
│   │   │   └── helpers.js       # Common helpers
│   │   └── script.js            # Main application script
│   ├── assets/                  # Static assets
│   │   ├── icons/               # Icon files
│   │   └── images/              # Image files
│   └── index.html               # Main HTML file
├── tests/                        # Test files
│   ├── unit/                    # Unit tests
│   ├── integration/             # Integration tests
│   └── setup.js                 # Test setup
├── docs/                        # Documentation
│   └── API.md                   # API documentation
├── config.js                    # Generated config (build output)
├── server.js                    # Legacy server (deprecated)
├── package.json                 # Dependencies and scripts
├── jest.config.js               # Jest testing configuration
├── .eslintrc.js                 # ESLint configuration
└── README.md                    # Project documentation
```

## Architecture Principles

### 1. Separation of Concerns
- **Controllers**: Handle HTTP requests and responses
- **Services**: Contain business logic and external API calls
- **Middleware**: Handle cross-cutting concerns (validation, error handling)
- **Routes**: Define API endpoints and route handlers

### 2. Configuration Management
- Centralized configuration in `src/config/index.js`
- Environment-specific settings
- Validation of required configuration
- Fallback values for optional settings

### 3. Error Handling
- Centralized error handling middleware
- Consistent error response format
- Proper HTTP status codes
- Development vs production error details

### 4. Input Validation
- Dedicated validation middleware
- File upload validation
- Business logic validation
- Input sanitization

### 5. Service Layer
- **OpenAIService**: Handles all AI-related operations
- **ImageService**: Manages image processing and storage
- **ApiService**: Frontend API communication
- **CurrencyService**: Currency conversion and exchange rates

## Backend Architecture

### Configuration (`src/config/`)
Centralized configuration management with environment-specific settings:

```javascript
const config = {
  server: { port, env, timeout },
  openai: { apiKey, model, maxTokens, temperature },
  upload: { maxFileSize, maxFiles, allowedTypes },
  blob: { token, enabled },
  rateLimit: { windowMs, max, message },
  currency: { default, supported, apiUrl }
};
```

### Controllers (`src/controllers/`)
Handle HTTP requests and delegate to services:

- **listingController.js**: Product listing generation
- Health check endpoints
- API information endpoints

### Services (`src/services/`)
Business logic and external integrations:

- **openaiService.js**: OpenAI API integration with prompt generation
- **imageService.js**: Image processing, compression, and storage

### Middleware (`src/middleware/`)
Cross-cutting concerns:

- **errorHandler.js**: Centralized error handling with specific error types
- **validation.js**: Input validation and sanitization

### Routes (`src/routes/`)
API endpoint definitions:

- **api.js**: RESTful API routes with middleware chain

## Frontend Architecture

### Services (`public/js/services/`)
Frontend business logic:

- **apiService.js**: HTTP client with error handling
- **currencyService.js**: Currency conversion and exchange rates

### Components (`public/js/components/`)
UI component logic:

- **auction-processor.js**: Auction-specific UI handling
- **ecommerce-processor.js**: Ecommerce-specific UI handling
- **autos-processor.js**: Automotive-specific UI handling

### Utils (`public/js/utils/`)
Common utility functions:

- **helpers.js**: Reusable helper functions

## API Design

### RESTful Endpoints
- `POST /api/generate` - Generate product listing
- `GET /api/health` - Health check
- `GET /api/info` - API information

### Request/Response Format
Consistent JSON responses with:
- `success`: Boolean status
- `data`: Response payload
- `error`: Error message (on failure)
- `timestamp`: Request timestamp
- `requestId`: Unique request identifier

## Error Handling Strategy

### Backend Error Types
1. **Validation Errors** (400): Invalid input
2. **File Upload Errors** (413): File size/count limits
3. **Timeout Errors** (408): Request timeout
4. **Rate Limit Errors** (429): Too many requests
5. **API Errors** (500): Internal server errors

### Frontend Error Handling
- Service-level error handling
- User-friendly error messages
- Retry mechanisms for transient errors
- Graceful degradation

## Testing Strategy

### Test Structure
- **Unit Tests**: Individual function/class testing
- **Integration Tests**: API endpoint testing
- **Component Tests**: Frontend component testing

### Test Configuration
- Jest for test runner
- Supertest for API testing
- Coverage reporting
- Test environment setup

## Development Workflow

### Scripts
- `npm start`: Production server
- `npm run dev`: Development server with hot reload
- `npm test`: Run tests
- `npm run lint`: Code linting
- `npm run build`: Build configuration

### Code Quality
- ESLint for code linting
- Consistent code formatting
- Error handling standards
- Documentation requirements

## Deployment Considerations

### Environment Variables
- `OPENAI_API_KEY`: Required for AI functionality
- `BLOB_READ_WRITE_TOKEN`: Optional for image storage
- `NODE_ENV`: Environment specification
- `PORT`: Server port

### Production Optimizations
- Image compression
- Rate limiting
- Error logging
- Health monitoring
- Graceful shutdown

## Security Considerations

### Input Validation
- File type validation
- File size limits
- Input sanitization
- SQL injection prevention

### API Security
- Rate limiting
- CORS configuration
- Request size limits
- Error information disclosure

### File Upload Security
- File type validation
- Size limits
- Malware scanning (future)
- Secure storage

## Performance Considerations

### Backend
- Image compression
- Request timeout handling
- Memory management
- Connection pooling

### Frontend
- Lazy loading
- Image optimization
- Caching strategies
- Bundle optimization

## Future Enhancements

### Planned Features
- User authentication
- Database integration
- Caching layer
- Monitoring and logging
- API versioning
- Webhook support

### Scalability
- Horizontal scaling
- Load balancing
- Database sharding
- CDN integration
- Microservices architecture
