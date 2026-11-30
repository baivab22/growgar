import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { isDbConnected } from "./configs/mongodb.js";
import { requireAuth } from "./middlewares/authMiddleware.js";
import authRouter from "./routes/authRoutes.js";
import educatorRouter from "./routes/educatorRoutes.js";
import courseRouter from "./routes/courseRoutes.js";
import userRouter from "./routes/userRoutes.js";
import certificateRouter from "./routes/certificateRoutes.js";
import adminRouter from "./routes/adminRoutes.js";
import paymentRouter from "./routes/paymentRoutes.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(
  helmet({
    // This is a JSON API consumed by a separate SPA; a CSP belongs on the client.
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

const configuredOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "https://lmsbackend-alpha.vercel.app",
];

app.use(
  cors({
    origin: (origin, callback) => {
      const allowed = [...defaultOrigins, ...configuredOrigins];
      if (!origin || allowed.includes(origin)) return callback(null, true);
      // Preview deployments must be listed explicitly in CORS_ORIGINS. A
      // substring match would allow unrelated apps on lookalike subdomains.
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  })
);

app.use(express.json({ limit: "1mb" }));

const skipLimits = () => process.env.NODE_ENV === "test";

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipLimits,
  message: { success: false, message: "Too many attempts. Try again in a few minutes." },
});

const paymentLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipLimits,
  message: { success: false, message: "Too many payment requests. Slow down." },
});

// Certificate IDs are short and public, so verification must not be enumerable.
const certificateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipLimits,
  message: {
    success: false,
    message: "Too many certificate checks. Try again in a few minutes.",
  },
});

app.get("/", (req, res) => res.send("Growgar API is running..."));
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", database: isDbConnected() ? "connected" : "offline" });
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/educator", educatorRouter);
app.use("/api/courses", courseRouter);
app.use("/api/payments", paymentLimiter, paymentRouter);
app.use("/api/user", requireAuth, userRouter);
app.use("/api/certificates", certificateLimiter, certificateRouter);
app.use("/api/admin", adminRouter);

app.use((req, _res, next) => {
  const error = new Error(`Can't find ${req.originalUrl} on this server!`);
  error.statusCode = 404;
  next(error);
});

app.use((err, _req, res, _next) => {
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || "Unexpected server error.";

  if (err.name === "MulterError") {
    statusCode = 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "The image must be smaller than 4 MB."
        : message;
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "This record already exists.";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid identifier.";
  } else if (err instanceof SyntaxError && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON body.";
  }

  if (statusCode >= 500) {
    console.error("API error:", err);
    if (process.env.NODE_ENV === "production") {
      message = "Something went wrong. Please try again later.";
    }
  }
  res.status(statusCode).json({
    status: "error",
    success: false,
    message,
  });
});

export default app;
