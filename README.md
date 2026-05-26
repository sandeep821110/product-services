# Product Services Microservice

Production-grade Node.js microservice for managing products with caching, event publishing, and robust error handling.

## Features

- ✅ RESTful API for product management (CRUD operations)
- ✅ MongoDB integration with soft-delete support
- ✅ Redis caching for improved performance
- ✅ RabbitMQ event publishing
- ✅ Comprehensive input validation
- ✅ Production-ready error handling
- ✅ Graceful shutdown and connection management
- ✅ Request logging and monitoring
- ✅ JWT authentication middleware
- ✅ Security headers with Helmet
- ✅ GZIP compression
- ✅ Pagination and filtering support

## Technology Stack

- **Node.js** - Runtime
- **Express.js** - Web framework
- **MongoDB** - Database
- **Redis** - Caching layer
- **Cloudinary** - Image hosting and management
- **RabbitMQ** - Message broker
- **JWT** - Authentication
- **Joi** - Input validation

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd product-services
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

## Environment Variables

See `.env.example` for all available configuration options:

- `NODE_ENV` - Environment (development/production)
- `PORT` - Server port (default: 5001)
- `MONGO_URI` - MongoDB connection string
- `RABBITMQ_URL` - RabbitMQ connection URL
- `REDIS_HOST`, `REDIS_PORT` - Redis configuration
- `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name
- `CLOUDINARY_API_KEY` - Cloudinary API key
- `CLOUDINARY_API_SECRET` - Cloudinary API secret
- `JWT_SECRET` - Secret key for JWT signing

## Running the Application

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

## API Endpoints

### Products

**Public Endpoints** (No authentication required):
- `GET /api/v1/products` - List products (with filtering/pagination)
- `GET /api/v1/products/:id` - Get product by ID

**Protected Endpoints** (Admin authentication required):
- `POST /api/v1/products` - Create product (Admin only)
- `PUT /api/v1/products/:id` - Update product (Admin only)
- `DELETE /api/v1/products/:id` - Delete product (Admin only)

### Health Check

- `GET /health` - Health check endpoint

## Request Examples

### Create Product (Admin Authentication Required)
```bash
curl -X POST http://localhost:5001/api/v1/products \
  -H "Authorization: Bearer <admin-jwt-token>" \
  -F "name=Laptop" \
  -F "price=999.99" \
  -F "category=Electronics" \
  -F "subCategory=Computers" \
  -F "description=A high-performance laptop." \
  -F "images=@/path/to/image1.jpg" \
  -F "images=@/path/to/image2.jpg"
```

### Get Products with Filtering (Public)
```bash
curl "http://localhost:5001/api/v1/products?page=1&limit=10&filters[category]=Electronics"
```

### Update Product (Admin Authentication Required)
```bash
curl -X PUT http://localhost:5001/api/v1/products/507f1f77bcf86cd799439011 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin-jwt-token>" \
  -d '{"discount": 15}'
```

### Delete Product (Admin Authentication Required)
```bash
curl -X DELETE http://localhost:5001/api/v1/products/507f1f77bcf86cd799439011 \
  -H "Authorization: Bearer <admin-jwt-token>"
```

## Authentication

All write operations (create, update, delete) require **admin authentication**. See [AUTHENTICATION.md](./AUTHENTICATION.md) for detailed authentication setup and examples.

Key points:
- Include `Authorization: Bearer <token>` header for protected endpoints
- Token must contain `role: "admin"` claim
- Read operations (list, get) are public

## Project Structure

```
src/
├── config/           # External service configurations
│   ├── db.js        # MongoDB connection
│   ├── rabbitmq.js  # RabbitMQ setup
│   └── redis.js     # Redis client
├── controllers/      # Request handlers
├── middleware/       # Express middleware
├── models/          # Database schemas
├── repositories/    # Data access layer
├── routes/          # API routes
├── services/        # Business logic
└── utils/           # Utility functions
```

## Error Handling

The application provides comprehensive error handling with appropriate HTTP status codes:

- `400` - Validation errors
- `401` - Authentication errors
- `404` - Resource not found
- `409` - Duplicate entry
- `500` - Internal server errors

## Caching Strategy

- **Product lists**: Cached for 5 minutes
- **Product details**: Cached for 1 hour
- Cache invalidation on product create/update/delete

## Graceful Shutdown

The application handles `SIGINT` and `SIGTERM` signals, closing all connections gracefully:
- HTTP server closure
- Database connection cleanup
- RabbitMQ connection closure
- Redis connection closure
- 30-second timeout for force shutdown

## Logging

Production-grade logging with timestamps and log levels:
- `ERROR` - Error-level logs
- `WARN` - Warning-level logs
- `INFO` - Information-level logs
- `DEBUG` - Debug-level logs (when DEBUG=true)

## Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use environment-specific `.env` file
- [ ] Configure CORS properly with specific origins
- [ ] Use strong JWT secret
- [ ] Enable HTTPS in production
- [ ] Configure database backups
- [ ] Set up monitoring and alerting
- [ ] Configure RabbitMQ persistence
- [ ] Use Redis persistence
- [ ] Implement rate limiting
- [ ] Set up proper logging aggregation

## Development

### Running Tests
```bash
npm test
```

### Linting (when configured)
```bash
npm run lint
```

## License

ISC
