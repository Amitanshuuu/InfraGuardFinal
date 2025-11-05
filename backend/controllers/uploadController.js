import { getCloudinaryClient } from '../config/cloudinary.js';

const buildDataUri = (file) => `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;

export const uploadImage = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Image file is required' });
  }

  try {
    const cloudinary = getCloudinaryClient();
    const folder = process.env.CLOUDINARY_UPLOAD_FOLDER || 'civic-issues';

    const result = await cloudinary.uploader.upload(buildDataUri(req.file), {
      folder,
      resource_type: 'image'
    });

    return res.status(201).json({ url: result.secure_url });
  } catch (error) {
    if (error.http_code) {
      error.statusCode = error.http_code;
    }

    return next(error);
  }
};
