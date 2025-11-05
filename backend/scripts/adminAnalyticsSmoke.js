import 'dotenv/config';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';

const run = async () => {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await connectDB(process.env.MONGO_URI);

  try {
    const admin = await User.create({
      name: 'Analytics Admin',
      email: `analytics${Date.now()}@example.com`,
      password: 'password123',
      role: 'admin'
    });

    const token = jwt.sign(
      { role: admin.role },
      process.env.JWT_SECRET,
      { subject: admin._id.toString(), expiresIn: '30m' }
    );

    const response = await supertest(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${token}`);

    console.log('Analytics status:', response.status);
    console.log('Analytics body:', response.body);
  } catch (error) {
    console.error('Analytics smoke test failed:', error);
  } finally {
    await disconnectDB();
  }
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
