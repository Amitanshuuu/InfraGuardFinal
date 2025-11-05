import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { Issue } from '../models/Issue.js';
import { User } from '../models/User.js';

const ensureGhostUser = async () => {
  const email = 'ghost-reporter@example.com';
  const existing = await User.findOne({ email });
  if (existing) {
    return existing;
  }

  return User.create({
    name: 'Ghost Reporter',
    email,
    password: 'ghost-password-123'
  });
};

const ghostReports = [
  {
    title: 'Ghost Cluster Report #1',
    description: 'Synthetic pothole report generated for hotspot visualization demo.',
    category: 'pothole',
    severity: 'high',
    location: {
      lat: 37.7749,
      lng: -122.4194
    },
    imageUrl:
      'https://images.unsplash.com/photo-1516357231954-91487b459602?auto=format&fit=crop&w=640&q=80'
  },
  {
    title: 'Ghost Cluster Report #2',
    description: 'Companion report to highlight repeated pothole complaints in the same block.',
    category: 'pothole',
    severity: 'medium',
    location: {
      lat: 37.77525,
      lng: -122.41915
    },
    imageUrl:
      'https://images.unsplash.com/photo-1505489255085-24ef0d520cc6?auto=format&fit=crop&w=640&q=80'
  },
  {
    title: 'Ghost Cluster Report #3',
    description: 'Another synthetic pothole submission to drive the high-density overlay.',
    category: 'pothole',
    severity: 'medium',
    location: {
      lat: 37.7756,
      lng: -122.41885
    },
    imageUrl:
      'https://images.unsplash.com/photo-1523419409541-0c1df022bdd5?auto=format&fit=crop&w=640&q=80'
  }
];

const run = async () => {
  const { MONGO_URI } = process.env;
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await connectDB(MONGO_URI);

  try {
    const reporter = await ensureGhostUser();

    await Issue.deleteMany({
      title: { $in: ghostReports.map((report) => report.title) }
    });

    const created = await Issue.create(
      ghostReports.map((report) => ({
        ...report,
        createdBy: reporter._id
      }))
    );

    console.log(`Created ${created.length} ghost reports tied to ${reporter.email}.`);
    created.forEach((issue) => {
      console.log(`- ${issue.title} @ (${issue.location.lat}, ${issue.location.lng})`);
    });
  } catch (error) {
    console.error('Failed to generate ghost reports:', error);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
};

run().catch((error) => {
  console.error('Unhandled error while generating ghost reports:', error);
  process.exitCode = 1;
});
