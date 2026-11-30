import { v2 as cloudinary } from "cloudinary";

export const isCloudinaryConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_SECRET_KEY
  );

const connectCloudinary = async () => {
  if (!isCloudinaryConfigured()) {
    console.warn(
      "⚠️  Cloudinary credentials missing. Course thumbnails will be stored with the course instead."
    );
    return false;
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_SECRET_KEY,
  });
  return true;
};

export default connectCloudinary;
