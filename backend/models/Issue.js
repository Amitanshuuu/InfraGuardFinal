import mongoose from 'mongoose';

const { Schema } = mongoose;

const locationSchema = new Schema(
  {
    lat: {
      type: Number,
      required: true
    },
    lng: {
      type: Number,
      required: true
    }
  },
  { _id: false }
);

const issueSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    imageUrl: {
      type: String,
      trim: true
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    severity: {
      type: String,
      required: true,
      trim: true
    },
    location: {
      type: locationSchema,
      required: true
    },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved'],
      default: 'Open',
      index: true
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    votes: {
      up: {
        type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
        default: []
      },
      down: {
        type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
        default: []
      }
    }
  },
  {
    timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' }
  }
);

export const Issue = mongoose.model('Issue', issueSchema);
