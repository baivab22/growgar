import "dotenv/config";
import http from "node:http";

import app from "./app.js";
import connectDB, { isDbConnected } from "./configs/mongodb.js";
import connectCloudinary from "./configs/cloudinary.js";

// The database retries in the background when Atlas is unreachable; endpoints
// return a clear 503 until it connects.
await connectDB();
await connectCloudinary();

if (!isDbConnected()) {
  console.warn(
    "⚠️  Server started without a database connection. Data endpoints will work once MongoDB is reachable."
  );
}

const PORT = process.env.PORT || 5000;
// A larger ceiling keeps older, bloated cached tokens from being rejected by
// Node's 16 KB default before Express can return a clear auth error.
http
  .createServer({ maxHeaderSize: 64 * 1024 }, app)
  .listen(PORT, () => {
    console.log(`Growgar API is running on port ${PORT}`);
  });
