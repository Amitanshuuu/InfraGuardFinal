import mongoose from 'mongoose';

const { Schema } = mongoose;

const coordinateSchema = new Schema(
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

const criticalZoneSchema = new Schema(
  {
    center: {
      type: coordinateSchema,
      required: true
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    issueCount: {
      type: Number,
      required: true,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

criticalZoneSchema.index({ category: 1 });
criticalZoneSchema.index({ 'center.lat': 1, 'center.lng': 1 });

export const CriticalZone = mongoose.model('CriticalZone', criticalZoneSchema);
