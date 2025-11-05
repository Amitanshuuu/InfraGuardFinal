import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { getCloudinaryClient } from '../config/cloudinary.js';

let mongoServer;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-key';
  process.env.CLOUDINARY_API_SECRET = 'test-secret';
  process.env.HUGGINGFACE_API_KEY = '';
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await connectDB(uri);
});

afterEach(async () => {
  await mongoose.connection.db.dropDatabase();
  jest.restoreAllMocks();
});

afterAll(async () => {
  await disconnectDB();
  await mongoServer.stop();
});

const registerUser = async (override = {}) => {
  const payload = {
    name: 'Test User',
    email: `user${Date.now()}@example.com`,
    password: 'password123',
    ...override
  };

  const response = await request(app).post('/api/auth/register').send(payload);
  return {
    token: response.body.token,
    user: response.body.user
  };
};

describe('Authentication flow', () => {
  it('registers a new user and returns a token', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'Citizen',
      email: 'citizen@example.com',
      password: 'password123'
    });

    expect(response.status).toBe(201);
    expect(response.body.token).toBeDefined();
    expect(response.body.user.email).toBe('citizen@example.com');
    expect(response.body.user.role).toBe('citizen');
  });

  it('logs in an existing user', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Citizen Two',
      email: 'citizen2@example.com',
      password: 'password123'
    });

    const response = await request(app).post('/api/auth/login').send({
      email: 'citizen2@example.com',
      password: 'password123'
    });

    expect(response.status).toBe(200);
    expect(response.body.token).toBeDefined();
  });
});

describe('Issue management', () => {
  it('creates and retrieves issues', async () => {
    const { token } = await registerUser();

    const createResponse = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Pothole on Main St',
        description: 'Large pothole causing traffic delays.',
        location: {
          lat: 40.7128,
          lng: -74.006
        },
        imageUrl: 'https://example.com/pothole.png',
        category: 'garbage',
        severity: 'high'
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.title).toBe('Pothole on Main St');
    expect(createResponse.body.status).toBe('Open');
    expect(createResponse.body.category).toBe('garbage');
    expect(createResponse.body.severity).toBe('high');

    const listResponse = await request(app).get('/api/issues');
    expect(listResponse.status).toBe(200);
    expect(listResponse.body).toHaveLength(1);

    const statusResponse = await request(app).get('/api/issues/Open');
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body[0].title).toBe('Pothole on Main St');
  });

  it('allows an admin to update the issue status', async () => {
    const { token: citizenToken } = await registerUser();
    const { token: adminToken } = await registerUser({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'password123',
      role: 'admin'
    });

    const issueResponse = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Broken street light',
        description: 'Street light not functioning near park.',
        location: {
          lat: 34.0522,
          lng: -118.2437
        }
      });

    const issueId = issueResponse.body._id;

    const updateResponse = await request(app)
      .patch(`/api/issues/${issueId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'In Progress' });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.status).toBe('In Progress');
  });
});

describe('Admin issue management', () => {
  it('allows an admin to list all issues', async () => {
    const { token: citizenToken } = await registerUser();
    const { token: adminToken } = await registerUser({ role: 'admin', email: 'adminlist@example.com' });

    await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Garbage pile',
        description: 'Overflowing garbage bins on the main road.',
        location: {
          lat: 40.0,
          lng: -73.0
        }
      });

    const response = await request(app)
      .get('/api/admin/issues')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
  });

  it('allows an admin to update issue status via admin routes', async () => {
    const { token: citizenToken } = await registerUser({ email: 'citizen-admin@example.com' });
    const { token: adminToken } = await registerUser({ role: 'admin', email: 'admin-update@example.com' });

    const issueResponse = await request(app)
      .post('/api/issues')
      .set('Authorization', `Bearer ${citizenToken}`)
      .send({
        title: 'Waterlogging',
        description: 'Water accumulation after rain near school.',
        location: {
          lat: 35.0,
          lng: -80.0
        }
      });

    const issueId = issueResponse.body._id;

    const updateResponse = await request(app)
      .patch(`/api/admin/issues/${issueId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Resolved' });

    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.status).toBe('Resolved');
  });

  it('returns analytics data for admin dashboard', async () => {
    const { token: adminToken } = await registerUser({ role: 'admin', email: 'analytics-admin@example.com' });

    await Promise.all(
      ['Open', 'Resolved', 'In Progress'].map((status, index) =>
        request(app)
          .post('/api/issues')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            title: `Issue ${index}`,
            description: 'Sample issue',
            location: {
              lat: 10 + index,
              lng: 20 + index
            },
            status,
            category: 'pothole'
          })
      )
    );

    const response = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body.totalIssues).toBeGreaterThanOrEqual(3);
    expect(response.body.monthlyTrend.length).toBeGreaterThan(0);
    expect(Array.isArray(response.body.issuesByCategory)).toBe(true);
  });
});

describe('Image upload', () => {
  it('uploads an image and returns its Cloudinary URL', async () => {
    const { token } = await registerUser();
    const cloudinary = getCloudinaryClient();
    const uploadSpy = jest
      .spyOn(cloudinary.uploader, 'upload')
      .mockResolvedValue({ secure_url: 'https://example.com/image.png' });

    const response = await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('fake-img-bytes'), 'photo.png');

    expect(response.status).toBe(201);
    expect(response.body.url).toBe('https://example.com/image.png');
    expect(uploadSpy).toHaveBeenCalled();
  });

  it('returns 400 when no file is provided', async () => {
    const { token } = await registerUser();

    const response = await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/image file/i);
  });
});
