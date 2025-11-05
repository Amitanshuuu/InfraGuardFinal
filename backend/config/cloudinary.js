import { v2 as cloudinary } from 'cloudinary';

let configured = false;

const requiredKeys = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
];

const configure = () => {
  if (configured) {
    return;
  }

  const missing = requiredKeys.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw Object.assign(new Error(`Missing Cloudinary configuration: ${missing.join(', ')}`), {
      statusCode: 500
    });
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });

  configured = true;
};

export const getCloudinaryClient = () => {
  configure();
  return cloudinary;
};
