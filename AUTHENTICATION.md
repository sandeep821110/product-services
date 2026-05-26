# Admin Authentication Implementation

This document explains the admin authentication requirements for product management operations.

## Protected Operations

The following operations now require **admin authentication**:

- ✅ `POST /api/v1/products` - Create product (Admin only)
- ✅ `PUT /api/v1/products/:id` - Update product (Admin only)
- ✅ `DELETE /api/v1/products/:id` - Delete product (Admin only)

## Public Operations

These operations remain **public** (no authentication required):

- `GET /api/v1/products` - List all products
- `GET /api/v1/products/:id` - Get single product
- `GET /health` - Health check

## Authentication Requirements

### Token Format
All protected endpoints require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <jwt-token>
```

### Token Requirements
The JWT token must contain:

```json
{
  "id": "user-id",
  "role": "admin",
  "email": "admin@example.com"
  // ... other claims
}
```

**Important**: The `role` field must be set to `"admin"` for protected operations.

## API Examples

### Create Product (Admin Only)
```bash
curl -X POST http://localhost:5001/api/v1/products \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -d '{
    "name": "Laptop",
    "price": 999.99,
    "discount": 10,
    "category": "Electronics",
    "subCategory": "Computers"
  }'
```

**Response (Success - 201)**
```json
{
  "success": true,
  "message": "Product created successfully",
  "data": {
    "_id": "507f1f77bcf86cd799439011",
    "name": "Laptop",
    "price": 999.99,
    "discount": 10,
    "discountPrice": 899.99,
    "category": "Electronics",
    "subCategory": "Computers",
    "createdAt": "2026-05-01T10:30:00Z",
    "updatedAt": "2026-05-01T10:30:00Z"
  }
}
```

**Response (No Token - 401)**
```json
{
  "success": false,
  "message": "No authorization token provided",
  "code": "NO_TOKEN"
}
```

**Response (Invalid Role - 403)**
```json
{
  "success": false,
  "message": "Admin access required",
  "code": "FORBIDDEN"
}
```

### Update Product (Admin Only)
```bash
curl -X PUT http://localhost:5001/api/v1/products/507f1f77bcf86cd799439011 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -d '{"discount": 15}'
```

### Delete Product (Admin Only)
```bash
curl -X DELETE http://localhost:5001/api/v1/products/507f1f77bcf86cd799439011 \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

### Get Products (Public)
```bash
curl http://localhost:5001/api/v1/products?page=1&limit=10
```

## Error Responses

### Missing Token
- **Status**: 401
- **Code**: `NO_TOKEN`
- **Message**: "No authorization token provided"

### Invalid Token Format
- **Status**: 401
- **Code**: `INVALID_FORMAT`
- **Message**: "Invalid token format. Use: Bearer <token>"

### Expired Token
- **Status**: 401
- **Code**: `TOKEN_EXPIRED`
- **Message**: "Token has expired"

### Invalid/Malformed Token
- **Status**: 401
- **Code**: `INVALID_TOKEN`
- **Message**: "Invalid or malformed token"

### Non-Admin User
- **Status**: 403
- **Code**: `FORBIDDEN`
- **Message**: "Admin access required"

## Security Best Practices

1. **Store tokens securely** - Never expose JWT tokens in logs or version control
2. **Use HTTPS** - Always use HTTPS in production to encrypt token transmission
3. **Token expiration** - Set appropriate token expiration times
4. **Strong secret** - Use a strong, randomly generated JWT_SECRET (minimum 32 characters)
5. **Role validation** - Always verify the `role` claim is exactly "admin"
6. **Audit logging** - All admin operations are logged with user information

## Testing Admin Operations

### Generate Test Token
```javascript
const jwt = require('jsonwebtoken');

const token = jwt.sign(
  {
    id: 'user-123',
    email: 'admin@example.com',
    role: 'admin'
  },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

console.log(token);
```

### Using in Tests
```bash
TOKEN=<generated-token>
curl -X POST http://localhost:5001/api/v1/products \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{...}'
```

## Middleware Chain

Protected routes follow this middleware chain:

```
Request → verifyToken → verifyAdmin → Controller
```

1. **verifyToken**: Extracts and validates JWT token
2. **verifyAdmin**: Checks if user role is "admin"
3. **Controller**: Processes the request

## Logging

All authentication events are logged:

- ✓ Successful token verification
- ✓ Missing/invalid tokens
- ✓ Admin access granted/denied
- ✓ Token expiration attempts
- ✓ Non-admin access attempts

Check application logs to monitor authentication attempts and security events.

## Future Enhancements

Consider implementing:

- [ ] Role-based access control (RBAC) for other roles
- [ ] Rate limiting on authentication endpoints
- [ ] OAuth2/OpenID Connect integration
- [ ] Multi-factor authentication (MFA)
- [ ] API key support for service-to-service communication
- [ ] Audit trail for all admin actions
- [ ] Token refresh mechanism
