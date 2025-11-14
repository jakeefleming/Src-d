import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import { connectDB } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import portfolioRoutes from './routes/portfolioRoutes.js';
import topTargetRoutes from './routes/topTargetRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import dealRoutes from './routes/dealRoutes.js';

dotenv.config();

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
app.use('/api/users/:userId/portfolio', portfolioRoutes);
app.use('/api/users/:userId/targets', topTargetRoutes);
app.use('/api/users/:userId/deals', dealRoutes);
app.use('/api/dashboard', dashboardRoutes);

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


