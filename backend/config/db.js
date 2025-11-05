import mongoose from 'mongoose';

let cachedConnection = null;

/**
 * Establish a singleton MongoDB connection using mongoose.
 * @param {string} mongoUri
 */
export const connectDB = async (mongoUri) => {
  if (cachedConnection) {
    return cachedConnection;
  }

  if (!mongoUri) {
    throw new Error('Missing MongoDB connection string');
  }

  mongoose.set('strictQuery', true);

  cachedConnection = await mongoose.connect(mongoUri, {
    autoIndex: true
  });

  return cachedConnection;
};

/**
 * Close the active MongoDB connection; primarily used for tests.
 */
export const disconnectDB = async () => {
  if (!cachedConnection) {
    return;
  }

  await mongoose.disconnect();
  cachedConnection = null;
};
