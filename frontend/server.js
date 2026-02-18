import express from 'express';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { existsSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5173;

// Serve static files from dist directory
const distPath = resolve(__dirname, 'dist');
const indexPath = resolve(distPath, 'index.html');

// Serve static assets (JS, CSS, images, etc.)
app.use(express.static(distPath, {
  // Don't serve index.html for static requests
  index: false,
}));

// Handle client-side routing - serve index.html for all routes
// This must be last to catch all routes not handled by static files
app.get('*', (req, res) => {
  if (existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('Frontend build not found. Please run npm run build.');
  }
});

app.listen(PORT, () => {
  console.log(`Frontend server running on port ${PORT}`);
});
