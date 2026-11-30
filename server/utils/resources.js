import path from "path";
import { RESOURCE_DIR } from "../configs/multer.js";

// Accept both the new resource shape and the Phase 1 { title, url } links so
// existing courses keep working without a migration.
export const normalizeResources = (rawResources = []) =>
  (Array.isArray(rawResources) ? rawResources : [])
    .filter((resource) => resource && (resource.url || resource.path))
    .map((resource, index) => {
      const url = String(resource.url || resource.path || "");
      return {
        resourceId: String(resource.resourceId || `res_${index + 1}`),
        title: String(resource.title || resource.fileName || `Resource ${index + 1}`),
        url,
        storagePath: resource.storagePath ? String(resource.storagePath) : undefined,
        mimeType: String(resource.mimeType || ""),
        sizeBytes: Number(resource.sizeBytes) || 0,
        uploadedAt: resource.uploadedAt || new Date(),
        uploadedBy: String(resource.uploadedBy || ""),
      };
    });

export const resourceProxyUrl = (courseId, lectureId, resourceId) =>
  `/api/user/resources/${courseId}/${encodeURIComponent(lectureId)}/${encodeURIComponent(resourceId)}`;

// Learner-facing resources always go through the access-controlled proxy.
// Internal disk paths and cloud storage URLs are never exposed here.
export const publicResources = (resources = [], courseId = "", lectureId = "") =>
  normalizeResources(resources).map((resource) => ({
    resourceId: resource.resourceId,
    title: resource.title,
    url: resourceProxyUrl(courseId, lectureId, resource.resourceId),
    mimeType: resource.mimeType,
    sizeBytes: resource.sizeBytes,
    uploadedAt: resource.uploadedAt,
  }));

export const safeResourcePath = (storagePath) => {
  if (!storagePath) return null;
  const resolved = path.resolve(String(storagePath));
  const root = path.resolve(RESOURCE_DIR);
  return resolved.startsWith(`${root}${path.sep}`) ? resolved : null;
};
