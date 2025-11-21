import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import authRoutes from './routes/authRoutes.js';
import issueRoutes from './routes/issueRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import commentRoutes from './routes/commentRoutes.js'; // TEMP: restored by automation — verify and remove if needed
import criticalZoneRoutes from './routes/criticalZoneRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import userRoutes from './routes/userRoutes.js';
import gamificationRoutes from './routes/gamificationRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

const explicitOrigins = process.env.CORS_ORIGINS?.split(',').map((origin) => origin.trim()) || [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175'
];

const allowedHosts = new Set(explicitOrigins);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        // Allow server-to-server or curl/Postman style requests without an Origin header.
        return callback(null, true);
      }

      const normalizedOrigin = origin.toLowerCase();

      if (allowedHosts.has(normalizedOrigin) || normalizedOrigin.startsWith('http://localhost:') || normalizedOrigin.startsWith('http://127.0.0.1:')) {
        return callback(null, true);
      }

      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/issues', issueRoutes);
app.use('/api/comments', commentRoutes); // TEMP: comments feature route
app.use('/api/critical-zones', criticalZoneRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/user', userRoutes);
app.use('/api/gamification', gamificationRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Not Found' });
});

app.use(errorHandler);

export default app;
