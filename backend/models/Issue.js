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
      enum: ['Open', 'Acknowledged', 'In Progress', 'Resolved'],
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

// Pre-save hook to ensure votes structure is always correct
issueSchema.pre('save', function (next) {
  if (!this.votes || Array.isArray(this.votes)) {
    this.votes = { up: [], down: [] };
  } else {
    if (!Array.isArray(this.votes.up)) {
      this.votes.up = [];
    }
    if (!Array.isArray(this.votes.down)) {
      this.votes.down = [];
    }
  }
  next();
});

export const Issue = mongoose.model('Issue', issueSchema);
