{
  "apps": [
    {
      "name": "product-service",
      "script": "src/index.js",
      "instances": "max",
      "exec_mode": "cluster",
      "node_args": "--max-old-space-size=2048",
      "env": {
        "NODE_ENV": "development",
        "PORT": 5001
      },
      "env_production": {
        "NODE_ENV": "production",
        "PORT": 5001
      },
      "error_file": "logs/error.log",
      "out_file": "logs/out.log",
      "log_file": "logs/combined.log",
      "time_format": "YYYY-MM-DD HH:mm:ss Z",
      "watch": false,
      "ignore_watch": ["node_modules", "logs", ".git"],
      "max_memory_restart": "500M",
      "merge_logs": true,
      "autorestart": true,
      "max_restarts": 10,
      "min_uptime": "10s",
      "wait_ready": true,
      "listen_timeout": 3000,
      "kill_timeout": 5000,
      "shutdown_with_message": true,
      "health_check": {
        "endpoint": "http://localhost:5001/health",
        "protocol": "http",
        "timeout": 5000
      }
    }
  ]
}
