import mongoose from 'mongoose';
import { Issue } from '../models/Issue.js';
import dotenv from 'dotenv';

dotenv.config();

const fixVotesStructure = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI is required');
    }
    
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    // Find all issues where votes is an array instead of an object
    const issuesWithArrayVotes = await Issue.find({
      votes: { $type: 'array' }
    });

    console.log(`Found ${issuesWithArrayVotes.length} issues with array votes structure`);

    if (issuesWithArrayVotes.length > 0) {
      // Update all issues with incorrect votes structure
      const result = await Issue.updateMany(
        { votes: { $type: 'array' } },
        {
          $set: {
            votes: {
              up: [],
              down: []
            }
          }
        }
      );

      console.log(`Fixed ${result.modifiedCount} issues`);
    }

    // Also check for issues where votes is missing
    const issuesWithoutVotes = await Issue.find({
      votes: { $exists: false }
    });

    console.log(`Found ${issuesWithoutVotes.length} issues without votes field`);

    if (issuesWithoutVotes.length > 0) {
      const result = await Issue.updateMany(
        { votes: { $exists: false } },
        {
          $set: {
            votes: {
              up: [],
              down: []
            }
          }
        }
      );

      console.log(`Added votes field to ${result.modifiedCount} issues`);
    }

    console.log('Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
};

fixVotesStructure();
