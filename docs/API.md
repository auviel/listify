# Auviel Upload Tool API Documentation

## Overview

The Auviel Upload Tool API provides AI-powered product listing generation for different business types including auctions, ecommerce, and automotive sales.

## Base URL

```
https://your-domain.com/api
```

## Authentication

Currently, no authentication is required. Rate limiting is applied to prevent abuse.

## Rate Limiting

- **Window**: 15 minutes
- **Limit**: 10 requests per IP
- **Headers**: Rate limit information is included in response headers

## Endpoints

### Generate Product Listing

**POST** `/api/generate`

Generate a product listing from uploaded images using AI analysis.

#### Request

**Content-Type**: `multipart/form-data`

**Parameters**:

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `images` | File[] | Yes | Array of image files (max 10) |
| `businessType` | String | No | Type of business: `auction`, `ecommerce`, `autos` (default: `auction`) |
| `aiPrompt` | String | No | Custom AI prompt for listing generation |

**Supported Image Formats**:
- JPEG (.jpg, .jpeg)
- PNG (.png)
- GIF (.gif)
- WebP (.webp)
- HEIC (.heic, .heif)

**File Limits**:
- Maximum file size: 20MB per file
- Maximum files: 10 per request
- Total request size: 200MB

#### Response

**Success (200)**:

```json
{
  "success": true,
  "data": {
    "title": "Vintage Antique Item",
    "startingBid": "$15.00",
    "reservePrice": "$25.00",
    "buyNowPrice": "$45.00",
    "historicSalesData": "Market research data...",
    "description": "Detailed product description...",
    "tags": "vintage, antique, collectible"
  },
  "usage": {
    "prompt_tokens": 1500,
    "completion_tokens": 800,
    "total_tokens": 2300
  },
  "requestId": "abc123def",
  "processingTime": 15000,
  "businessType": "auction",
  "imageCount": 3
}
```

**Error (400)**:

```json
{
  "success": false,
  "error": "No images uploaded",
  "requestId": "abc123def",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

**Error (413)**:

```json
{
  "success": false,
  "error": "File too large. Maximum size is 20MB.",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

**Error (429)**:

```json
{
  "success": false,
  "error": "Rate limit exceeded. Please wait a moment before trying again.",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

### Health Check

**GET** `/api/health`

Get the current health status of the service.

#### Response

```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "environment": "production",
  "version": "2.0.0",
  "uptime": 3600,
  "memory": {
    "rss": 50000000,
    "heapTotal": 20000000,
    "heapUsed": 15000000,
    "external": 1000000
  },
  "config": {
    "openai": {
      "configured": true,
      "model": "gpt-4o-mini"
    },
    "blob": {
      "enabled": true
    },
    "upload": {
      "maxFileSize": 20971520,
      "maxFiles": 10,
      "allowedTypes": ["image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif"]
    }
  }
}
```

### API Information

**GET** `/api/info`

Get general information about the API.

#### Response

```json
{
  "name": "Auviel Upload Tool API",
  "version": "2.0.0",
  "description": "AI-powered product listing generation service",
  "endpoints": {
    "POST /api/generate": "Generate product listing from images",
    "GET /api/health": "Get service health status",
    "GET /api/info": "Get API information"
  },
  "supportedBusinessTypes": ["auction", "ecommerce", "autos"],
  "supportedImageFormats": ["image/jpeg", "image/png", "image/gif", "image/webp", "image/heic", "image/heif"],
  "maxFileSize": 20971520,
  "maxFiles": 10,
  "rateLimit": {
    "windowMs": 900000,
    "max": 10
  }
}
```

## Business Types

### Auction
- **Starting Bid**: Competitive entry point to attract bidders
- **Reserve Price**: Minimum acceptable sale price
- **Buy Now Price**: Instant purchase option (typically 20-30% above market value)

### Ecommerce
- **Regular Price**: Standard retail price
- **Sale Price**: Discounted promotional price (typically 15-25% off)
- **Wholesale Price**: Bulk purchase pricing (typically 40-60% of retail)

### Autos
- **Market Value**: Current market valuation (KBB/NADA equivalent)
- **Asking Price**: Competitive asking price
- **Trade Value**: Dealer trade-in estimate

## Error Codes

| Code | Description |
|------|-------------|
| 400 | Bad Request - Invalid input or missing required fields |
| 401 | Unauthorized - Invalid API key |
| 408 | Request Timeout - AI analysis taking too long |
| 413 | Payload Too Large - File size or count exceeds limits |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Internal Server Error - Unexpected server error |

## Examples

### cURL Example

```bash
curl -X POST https://your-domain.com/api/generate \
  -F "images=@product1.jpg" \
  -F "images=@product2.jpg" \
  -F "businessType=ecommerce" \
  -H "Content-Type: multipart/form-data"
```

### JavaScript Example

```javascript
const formData = new FormData();
formData.append('images', fileInput.files[0]);
formData.append('businessType', 'auction');

fetch('/api/generate', {
  method: 'POST',
  body: formData
})
.then(response => response.json())
.then(data => {
  if (data.success) {
    console.log('Generated listing:', data.data);
  } else {
    console.error('Error:', data.error);
  }
});
```

## Rate Limiting Headers

The API includes rate limiting information in response headers:

- `X-RateLimit-Limit`: Maximum requests per window
- `X-RateLimit-Remaining`: Remaining requests in current window
- `X-RateLimit-Reset`: Time when the rate limit resets (Unix timestamp)

## Support

For support or questions, please contact the development team or create an issue in the project repository.
