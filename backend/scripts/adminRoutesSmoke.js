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

  let admin;
  let citizen;

  try {
    citizen = await User.create({
      name: 'Citizen Smoke',
      email: `citizen${Date.now()}@example.com`,
      password: 'password123'
    });

    admin = await User.create({
      name: 'Admin Smoke',
      email: `admin${Date.now()}@example.com`,
      password: 'password123',
      role: 'admin'
    });

    const citizenToken = jwt.sign(
      { role: citizen.role },
      process.env.JWT_SECRET,
      { subject: citizen._id.toString(), expiresIn: '30m' }
    );

    const adminToken = jwt.sign(
      { role: admin.role },
      process.env.JWT_SECRET,
      { subject: admin._id.toString(), expiresIn: '30m' }
    );

    const issueResponse = await supertest(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Road crack near school',
        description: 'Crack forming on the main road near the elementary school.',
        location: {
          lat: 28.5,
          lng: 77.2
        }
      });

    console.log('Create issue status:', issueResponse.status);

    const listResponse = await supertest(app)
      .get('/api/admin/issues')
      .set('Authorization', `Bearer ${adminToken}`);

    console.log('Admin list status:', listResponse.status);
    console.log('Admin list count:', listResponse.body.length);

    const issueId = issueResponse.body._id;

    const updateResponse = await supertest(app)
      .patch(`/api/admin/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Resolved' });

    console.log('Admin update status:', updateResponse.status);
    console.log('Updated issue status:', updateResponse.body.status);
  } catch (error) {
    console.error('Admin smoke test failed:', error);
  } finally {
    await disconnectDB();
  }
};

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
