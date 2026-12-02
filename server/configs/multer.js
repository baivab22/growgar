import fs from "fs";
import path from "path";
import multer from "multer";

const storage = multer.diskStorage({});

// Thumbnails can be stored inline with the course when Cloudinary is not
// configured, so keep uploads well below MongoDB's 16 MB document limit.
const upload = multer({ storage, limits: { fileSize: 4 * 1024 * 1024 } });

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const imageOnly = (_, file, callback) => {
  if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
    const error = new Error("Only JPG, PNG, WEBP or GIF images are accepted.");
    error.statusCode = 400;
    return callback(error);
  }
  return callback(null, true);
};

// Payment proof and QR images never touch disk: they are either streamed to
// Cloudinary or stored inline with their record.
const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 },
  fileFilter: imageOnly,
});

// Lesson resources are files, not MongoDB documents. They live on disk (or in
// Cloudinary when configured) and are only reachable through an authorised API
// endpoint, never through a public static route.
const RESOURCE_DIR = path.resolve(process.cwd(), "uploads", "resources");
fs.mkdirSync(RESOURCE_DIR, { recursive: true });

const ALLOWED_RESOURCE_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
]);

const ALLOWED_RESOURCE_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".zip",
  ".txt",
]);

export const isAllowedResource = (file) =>
  Boolean(
    file &&
      ALLOWED_RESOURCE_TYPES.has(file.mimetype) &&
      ALLOWED_RESOURCE_EXTENSIONS.has(path.extname(file.originalname || "").toLowerCase())
  );

const resourceOnly = (_, file, callback) => {
  if (!isAllowedResource(file)) {
    const error = new Error(
      "Only PDF, DOC/DOCX, PPT/PPTX, ZIP and TXT resources are accepted."
    );
    error.statusCode = 400;
    return callback(error);
  }
  return callback(null, true);
};

const resourceStorage = multer.diskStorage({
  destination: (_, __, callback) => callback(null, RESOURCE_DIR),
  filename: (_, file, callback) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    callback(null, `${Date.now()}_${crypto.randomUUID()}${extension}`);
  },
});

const resourceUpload = multer({
  storage: resourceStorage,
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: resourceOnly,
});

// Signature photographs are printed on certificates, so they stay small: a
// 2 MB cap keeps the inline (no-Cloudinary) storage from bloating profile and
// verification payloads. The size error is reported here so the global
// handler's generic 4 MB wording does not apply.
const signatureUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: imageOnly,
});
const signatureSingle = signatureUpload.single("signature");

export const uploadEvidence = memoryUpload.single("screenshot");
export const uploadSignature = (req, res, next) =>
  signatureSingle(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        message: "The signature photograph must be smaller than 2 MB.",
      });
    }
    return next(error);
  });
export const uploadQrImage = memoryUpload.single("qrImage");
export const uploadProfileImage = memoryUpload.single("image");
export const uploadResource = resourceUpload.single("resource");
export { ALLOWED_IMAGE_TYPES, ALLOWED_RESOURCE_TYPES, RESOURCE_DIR };
export default upload;
