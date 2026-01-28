import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync } from 'fs';

// Get the directory of the current module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from the backend directory (parent of src/)
const envPath = join(__dirname, '..', '.env');
const result = dotenv.config({ path: envPath });

if (result.error) {
  console.warn('Warning: Could not load .env file:', result.error.message);
} else if (!existsSync(envPath)) {
  console.warn(`Warning: .env file not found at ${envPath}`);
} else {
  const loadedVars = Object.keys(result.parsed || {}).length;
  console.log(`Loaded ${loadedVars} environment variable(s) from .env`);
}

import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import targetRoutes from './routes/targetRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import csvProcessorRoutes from './routes/csvProcessorRoutes.js';
import outreachRoutes from './routes/outreachRoutes.js';

const app = express();

// Middleware
app.disable('etag');
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'backend', env: process.env.NODE_ENV || 'development' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/portfolio', assetRoutes);
app.use('/api/users/:userId/uploads', uploadRoutes);
app.use('/api/targets', targetRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/process-csv', csvProcessorRoutes);
app.use('/api/outreach', outreachRoutes);

// Start
const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await connectDB();
    app.listen(PORT, () => console.log(`API server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('Failed to start server', err);
    process.exit(1);
  }
}

start();


