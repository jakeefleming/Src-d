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

// Verify build exists
if (!existsSync(indexPath)) {
  console.error('ERROR: Frontend build not found at', indexPath);
  console.error('Please run: cd frontend && npm run build');
}

// Serve static assets (JS, CSS, images, etc.) - only files that exist
app.use(express.static(distPath, {
  index: false,
  fallthrough: true, // Continue to next middleware if file not found
}));

// Handle client-side routing - serve index.html for all routes
// This must be last to catch all routes not handled by static files
app.get('*', (req, res) => {
  console.log(`[Frontend] Serving route: ${req.path}`);
  
  if (existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    console.error('ERROR: index.html not found at', indexPath);
    res.status(500).send('Frontend build not found. Please run npm run build.');
  }
});

app.listen(PORT, () => {
  console.log(`Frontend server running on port ${PORT}`);
  console.log(`Serving from: ${distPath}`);
  console.log(`Index file exists: ${existsSync(indexPath)}`);
});
