# Load Balancing & Scalability Guide

This document covers the load balancing setup for distributing requests across multiple instances for improved performance and reliability.

## Architecture Overview

```
                        ┌─────────────┐
                        │   Clients   │
                        └──────┬──────┘
                               │
                        ┌──────▼──────────────┐
                        │  NGINX Load        │
                        │  Balancer (80)     │
                        └──────┬─────────────┘
                               │
                ┌──────────────┬──────────────┬──────────────┐
                │              │              │              │
        ┌───────▼────┐  ┌──────▼────┐ ┌──────▼────┐ ┌──────▼────┐
        │ Product    │  │ Product   │ │ Product   │ │ Product   │
        │ Instance 1 │  │ Instance 2│ │ Instance 3│ │ Instance 4│
        │ (Cluster)  │  │ (Cluster) │ │ (Cluster) │ │ (Cluster) │
        └─────┬──────┘  └────┬──────┘ └────┬──────┘ └────┬──────┘
              │              │             │             │
              └──────────────┼─────────────┼─────────────┘
                             │
                    ┌────────┴────────┐
                    │                 │
            ┌───────▼──────┐  ┌──────▼───────┐
            │   MongoDB    │  │    Redis     │
            │   Database   │  │    Cache     │
            └──────────────┘  └──────────────┘
                    │
            ┌───────▼──────────┐
            │   RabbitMQ       │
            │   Message Broker │
            └──────────────────┘
```

## Load Balancing Methods

### 1. NGINX Round-Robin (Default)
- **Algorithm**: Distributes requests equally among backend servers
- **Use Case**: Uniform server capabilities
- **Configuration**: Already enabled in `nginx.conf`

```nginx
upstream product_service {
  server product-service-1:5001;
  server product-service-2:5001;
  server product-service-3:5001;
}
```

### 2. Least Connections
- **Algorithm**: Routes to server with fewest active connections
- **Use Case**: Long-lived connections or variable request duration
- **Configuration**:

```nginx
upstream product_service {
  least_conn;
  server product-service-1:5001;
  server product-service-2:5001;
  server product-service-3:5001;
}
```

### 3. IP Hash
- **Algorithm**: Routes client to same server based on IP
- **Use Case**: Session persistence without external state
- **Configuration**:

```nginx
upstream product_service {
  ip_hash;
  server product-service-1:5001;
  server product-service-2:5001;
  server product-service-3:5001;
}
```

### 4. Weighted Distribution
- **Algorithm**: Routes based on weight (priority)
- **Use Case**: Different server capacities
- **Configuration**:

```nginx
upstream product_service {
  server product-service-1:5001 weight=5;  # Handles 5x more traffic
  server product-service-2:5001 weight=3;  # Handles 3x more traffic
  server product-service-3:5001 weight=2;  # Handles 2x more traffic
}
```

## Horizontal Scaling

### Option 1: Docker Compose (Development/Testing)

**Scale to 3 instances:**
```bash
docker-compose up --scale product-service=3
```

**Scale to 5 instances:**
```bash
docker-compose up --scale product-service=5
```

**Or modify `docker-compose.yml`:**
```yaml
product-service:
  deploy:
    replicas: 3  # Change this value
```

Then start:
```bash
docker-compose up -d
```

### Option 2: Kubernetes (Production)

Create `k8s-deployment.yaml`:
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: product-service
spec:
  replicas: 5  # Scale to 5 pods
  selector:
    matchLabels:
      app: product-service
  template:
    metadata:
      labels:
        app: product-service
    spec:
      containers:
      - name: product-service
        image: product-services:latest
        ports:
        - containerPort: 5001
        resources:
          requests:
            memory: "256Mi"
            cpu: "500m"
          limits:
            memory: "512Mi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 5001
          initialDelaySeconds: 10
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 5001
          initialDelaySeconds: 5
          periodSeconds: 5
```

Apply:
```bash
kubectl apply -f k8s-deployment.yaml
```

### Option 3: PM2 Cluster Mode (Single Server)

**Start with cluster mode:**
```bash
npm install -g pm2
pm2 start ecosystem.config.js --env production
```

**Scale to 8 processes:**
```bash
pm2 scale product-service 8
```

**Monitor:**
```bash
pm2 monit
```

## Vertical Scaling (Single Instance)

### Node.js Cluster Mode
Enabled via `cluster.js` - uses all CPU cores:

```bash
# Enable cluster mode
CLUSTER_MODE=true WORKERS=8 npm start
```

**Or in Docker:**
```yaml
environment:
  CLUSTER_MODE: "true"
  WORKERS: "8"  # Adjust to CPU cores
```

## Load Balancing Configuration

### NGINX Configuration

Update `nginx.conf` upstream block for multiple instances:

```nginx
upstream product_service {
  keepalive 32;
  
  # Development (single instance)
  server product-service:5001 weight=1 max_fails=3 fail_timeout=60s;
  
  # Production (multiple instances)
  # server product-service-1:5001 weight=1 max_fails=3 fail_timeout=60s;
  # server product-service-2:5001 weight=1 max_fails=3 fail_timeout=60s;
  # server product-service-3:5001 weight=1 max_fails=3 fail_timeout=60s;
  # server product-service-4:5001 weight=1 max_fails=3 fail_timeout=60s;
}
```

### Health Checks

NGINX automatically detects failed servers:

```nginx
upstream product_service {
  server product-service-1:5001 max_fails=3 fail_timeout=60s;
  # If 3 requests fail within 60s, server is marked down
  # Retry after 60s
}
```

## Session Management

For distributed deployments, ensure session data is shared:

### Using Redis (Recommended)
```javascript
// Store sessions in Redis
app.use(session({
  store: new RedisStore(),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: true
}));
```

### Sticky Sessions (NGINX)
For session affinity, use IP hash:

```nginx
upstream product_service {
  ip_hash;  # Routes from same IP to same server
  server product-service-1:5001;
  server product-service-2:5001;
  server product-service-3:5001;
}
```

## Performance Optimization

### Connection Pooling
```nginx
upstream product_service {
  keepalive 32;  # Reuse connections
}
```

### Caching
```nginx
proxy_cache_path /var/cache/nginx levels=1:2 keys_zone=api_cache:10m;

location /api/ {
  proxy_cache api_cache;
  proxy_cache_valid 200 1m;
  proxy_cache_valid 404 1m;
  add_header X-Cache-Status $upstream_cache_status;
}
```

### Compression
```nginx
gzip on;
gzip_comp_level 6;
gzip_types text/plain text/css application/json;
```

## Monitoring & Metrics

### NGINX Status Module
```nginx
location /nginx_status {
  stub_status on;
  access_log off;
  allow 127.0.0.1;
  deny all;
}
```

### PM2 Monitoring
```bash
pm2 monit
pm2 logs
pm2 info product-service
```

### Docker Stats
```bash
docker stats
docker ps
```

## Auto-Scaling Policies

### CPU-based (Recommended)
```yaml
# Scale when CPU > 70%
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: product-service-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: product-service
  minReplicas: 2
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
```

### Memory-based
```yaml
metrics:
- type: Resource
  resource:
    name: memory
    target:
      type: Utilization
      averageUtilization: 80
```

## Deployment Checklist

### Local Development
- [ ] Test single instance: `npm run dev`
- [ ] Test with cluster mode: `CLUSTER_MODE=true npm start`
- [ ] Test with Docker: `docker-compose up`

### Staging (Multiple Instances)
- [ ] Scale to 3 instances: `docker-compose up --scale product-service=3`
- [ ] Run load tests
- [ ] Monitor NGINX load distribution
- [ ] Check Redis cache hits

### Production (Multiple Replicas)
- [ ] Deploy to Kubernetes with 5+ replicas
- [ ] Enable auto-scaling (CPU-based)
- [ ] Set up monitoring (Prometheus, Grafana)
- [ ] Configure alerts for instance failures
- [ ] Enable distributed tracing
- [ ] Set up centralized logging

## Load Testing

### Using Apache Bench
```bash
ab -n 10000 -c 100 http://localhost/api/v1/products
# 10,000 requests with 100 concurrent
```

### Using wrk
```bash
wrk -t12 -c400 -d30s http://localhost/api/v1/products
# 12 threads, 400 connections, 30 seconds
```

### Using Artillery
```bash
npm install -g artillery
artillery quick --count 100 --num 1000 http://localhost/api/v1/products
```

## Troubleshooting

### High CPU Usage
- Increase worker count: `WORKERS=16`
- Enable compression in NGINX
- Optimize database queries

### High Memory Usage
- Set memory limit: `--max-old-space-size=2048`
- Check for memory leaks
- Implement garbage collection tuning

### Request Timeouts
- Increase proxy timeout in NGINX
- Check backend instance health
- Monitor database performance

### Uneven Load Distribution
- Check NGINX algorithm (round-robin vs least_conn)
- Verify all backends are healthy
- Check for sticky sessions
- Monitor instance response times

## Scaling Formula

```
Throughput = Instances × Avg Requests/Instance/sec

Example:
- 1 instance: 100 req/s
- 3 instances: 300 req/s
- 5 instances: 500 req/s
- N instances: N × 100 req/s
```

## References

- [NGINX Load Balancing](https://nginx.org/en/docs/http/load_balancing.html)
- [Node.js Cluster Module](https://nodejs.org/api/cluster.html)
- [PM2 Documentation](https://pm2.keymetrics.io/)
- [Kubernetes Autoscaling](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Docker Compose Scale](https://docs.docker.com/compose/compose-file/compose-file-v3/#deploy)
