// Root entry point - delegates to src/index.js
import('./src/index.js').catch((err) => {
  console.error('Failed to start application:', err);
  process.exit(1);
});