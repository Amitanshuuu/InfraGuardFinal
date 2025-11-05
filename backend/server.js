import dotenv from 'dotenv';
import http from 'http';
import app from './app.js';
import { connectDB } from './config/db.js';

dotenv.config();

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;

const server = http.createServer(app);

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
