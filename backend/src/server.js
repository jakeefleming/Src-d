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
import uploadRoutes from './routes/uploadRoutes.js';
import targetRoutes from './routes/targetRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import csvProcessorRoutes from './routes/csvProcessorRoutes.js';
import outreachRoutes from './routes/outreachRoutes.js';
import gmailRoutes from './routes/gmailRoutes.js';
import outlookRoutes from './routes/outlookRoutes.js';
import estimateRoutes from './routes/estimateRoutes.js';
import { ensureScoringDependencies } from './utils/scoringService.js';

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

// Root route
app.get('/', (req, res) => {
  res.json({ 
    ok: true, 
    service: 'backend', 
    message: 'Src\'d API Server',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      users: '/api/users',
      targets: '/api/targets',
      dashboard: '/api/dashboard',
      uploads: '/api/users/:userId/uploads',
      outreach: '/api/outreach',
      gmail: '/api/auth/gmail',
      outlook: '/api/auth/outlook'
    }
  });
});

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'backend', env: process.env.NODE_ENV || 'development' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/users/:userId/uploads', uploadRoutes);
app.use('/api/targets', targetRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/process-csv', csvProcessorRoutes);
app.use('/api/estimates', estimateRoutes);
app.use('/api/outreach', outreachRoutes);
app.use('/api/auth/gmail', gmailRoutes);
app.use('/api/auth/outlook', outlookRoutes);

// Start
const PORT = process.env.PORT || 4000;

async function start() {
  try {
    await connectDB();

    // Pre-warm scoring deps so first Re-Score doesn't run pip during request (avoids timeout/restart)
    ensureScoringDependencies().catch((err) => {
      console.warn('Scoring deps pre-warm (non-blocking):', err?.message || err);
    });
    
    // Check Google OAuth configuration on startup
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    const hasGoogleClientId = !!googleClientId && googleClientId.length > 0;
    const hasGoogleClientSecret = !!googleClientSecret && googleClientSecret.length > 0;
    
    if (!hasGoogleClientId || !hasGoogleClientSecret) {
      console.warn('⚠️  WARNING: Google OAuth credentials not configured!');
      console.warn('   GOOGLE_CLIENT_ID:', hasGoogleClientId ? '✓ Set' : `✗ Missing or empty (value: "${googleClientId || 'undefined'}")`);
      console.warn('   GOOGLE_CLIENT_SECRET:', hasGoogleClientSecret ? '✓ Set' : `✗ Missing or empty (value: "${googleClientSecret ? '***' : 'undefined'}")`);
      console.warn('   Google Sign-In and Gmail features will not work until these are configured.');
      console.warn('   Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your .env file with actual values.');
    } else {
      console.log('✓ Google OAuth credentials configured');
    }

    // Check Microsoft OAuth configuration on startup
    const microsoftClientId = process.env.MICROSOFT_CLIENT_ID?.trim();
    const microsoftClientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim();
    const hasMicrosoftClientId = !!microsoftClientId && microsoftClientId.length > 0;
    const hasMicrosoftClientSecret = !!microsoftClientSecret && microsoftClientSecret.length > 0;
    
    if (!hasMicrosoftClientId || !hasMicrosoftClientSecret) {
      console.warn('⚠️  WARNING: Microsoft OAuth credentials not configured!');
      console.warn('   MICROSOFT_CLIENT_ID:', hasMicrosoftClientId ? '✓ Set' : `✗ Missing or empty (value: "${microsoftClientId || 'undefined'}")`);
      console.warn('   MICROSOFT_CLIENT_SECRET:', hasMicrosoftClientSecret ? '✓ Set' : `✗ Missing or empty (value: "${microsoftClientSecret ? '***' : 'undefined'}")`);
      console.warn('   Microsoft Sign-In and Outlook features will not work until these are configured.');
      console.warn('   Please add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET to your .env file with actual values.');
    } else {
      console.log('✓ Microsoft OAuth credentials configured');
    }
    
    app.listen(PORT, () => console.log(`API server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('Failed to start server', err);
    process.exit(1);
  }
}

start();


