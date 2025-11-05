import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';

const ensureTestImage = () => {
  const imagePath = path.resolve('upload-test.png');
  if (!fs.existsSync(imagePath)) {
    const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAAWgmWQ0AAAAASUVORK5CYII=';
    fs.writeFileSync(imagePath, Buffer.from(base64, 'base64'));
  }
  return imagePath;
};

const run = async () => {
  let user;

  try {
    if (!process.env.MONGO_URI) {
      throw new Error('Missing MONGO_URI environment variable');
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('Missing JWT_SECRET environment variable');
    }

    await connectDB(process.env.MONGO_URI);

    const email = `uploader${Date.now()}@example.com`;
    user = await User.create({
      name: 'Smoke Tester',
      email,
      password: 'password123'
    });

    const token = jwt.sign(
      { role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h', subject: user._id.toString() }
    );

    const imagePath = ensureTestImage();

    const response = await supertest(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', fs.readFileSync(imagePath), 'upload-test.png');

    console.log('Upload status:', response.status);
    console.log('Response body:', response.body);
  } catch (error) {
    console.error('Smoke test failed:', error);
  } finally {
    if (user) {
      await User.deleteOne({ _id: user._id });
    }

    await disconnectDB();
  }
};

run();
