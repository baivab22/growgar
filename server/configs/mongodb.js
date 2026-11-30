import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.warn(
    "⚠️  Missing MONGODB_URI. Set it in server/.env to enable database features."
  );
}

mongoose.connection.on("connected", () => console.log("Database connected ✅"));
mongoose.connection.on("error", (err) =>
  console.warn(`❌ Database connection error: ${err.message}`)
);
mongoose.connection.on("disconnected", () =>
  console.warn("⚠️  Database disconnected")
);

export const isDbConnected = () => mongoose.connection.readyState === 1;

// Use in endpoints that need the database so the API returns a clear
// response instead of crashing while Atlas is unavailable.
export const ensureDb = (res) => {
  if (isDbConnected()) return true;

  res.status(503).json({
    status: "error",
    success: false,
    message:
      "Database is not connected. Check MONGODB_URI / network access in server/.env.",
  });
  return false;
};

let retryTimer;

const connectDB = async () => {
  if (!MONGODB_URI) return false;
  if (isDbConnected()) return true;

  try {
    await mongoose.connect(MONGODB_URI, {
      dbName: "lms",
      serverSelectionTimeoutMS: 10000,
    });
    if (retryTimer) {
      clearInterval(retryTimer);
      retryTimer = undefined;
    }
    return true;
  } catch (error) {
    console.warn(`⚠️  Database not available yet: ${error.message}`);

    // Keep retrying in the background so the API works as soon as Atlas is back.
    if (!retryTimer) {
      retryTimer = setInterval(() => {
        if (isDbConnected()) {
          clearInterval(retryTimer);
          retryTimer = undefined;
          return;
        }
        mongoose
          .connect(MONGODB_URI, {
            dbName: "lms",
            serverSelectionTimeoutMS: 10000,
          })
          .catch(() => {}); // logged by the connection "error" handler
      }, 30000);
      retryTimer.unref?.();
    }
    return false;
  }
};

export default connectDB;
