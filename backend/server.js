import dotenv from 'dotenv';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io'; // TEMP: restored by automation — verify and remove if needed
import app from './app.js';
import { connectDB } from './config/db.js';

dotenv.config();

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;

const server = http.createServer(app);

// Socket.io bootstrap (minimal, CORS aligned with existing express CORS settings)
const allowedOrigins = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()) || [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175'
];

const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.toLowerCase();
      if (
        allowedOrigins.includes(normalized) ||
        normalized.startsWith('http://localhost:') ||
        normalized.startsWith('http://127.0.0.1:')
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by socket CORS`));
    },
    credentials: true
  }
});
app.set('io', io); // Controllers access via req.app.get('io')
io.on('connection', (socket) => {
  // TEMP: connection debug — remove if noisy
  // eslint-disable-next-line no-console
  console.log('Socket connected', socket.id);
});

const start = async () => {
  try {
    await connectDB(MONGO_URI);
    server.listen(PORT, () => {
      // eslint-disable-next-line no-console
      console.log(`Server ready on port ${PORT}`);
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

start();

export { server };
