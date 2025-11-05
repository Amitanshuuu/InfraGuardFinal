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

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required');
  }

  await connectDB(process.env.MONGO_URI);

  try {
    const email = `tester${Date.now()}@example.com`;
    const user = await User.create({
      name: 'AI Tester',
      email,
      password: 'password123'
    });

    const token = jwt.sign(
      { role: user.role },
      process.env.JWT_SECRET,
      {
        expiresIn: '30m',
        subject: user._id.toString()
      }
    );

    const payload = {
      title: 'Street light flickering near park',
      description:
        'The street light on Elm Street near the park flickers intermittently and causes dark spots each night.',
      location: {
        lat: 28.6139,
        lng: 77.209
      },
      imageUrl:
        'https://upload.wikimedia.org/wikipedia/commons/thumb/7/76/Streets_light_poles.jpg/320px-Streets_light_poles.jpg'
    };

    const response = await supertest(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);

    console.log('Status:', response.status);
    console.log('Body:', response.body);
  } catch (error) {
    console.error('Failed to create issue:', error);
  } finally {
    await disconnectDB();
  }
};

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
