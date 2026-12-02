import Certificate from "../models/Certificate.js";
import CourseProgress from "../models/CourseProgress.js";
import { ensureDb } from "../configs/mongodb.js";
import { generateCertificatePdf } from "../utils/certificatePdf.js";
import {
  decodeCertificateId,
  ensureDisplayId,
  instructorSignatureFor,
  maybeIssueCertificate,
  normalizeCertificateId,
} from "../utils/certificate.js";

// Public: anyone with the ID can check whether a certificate is genuine.
export const verifyCertificate = async (req, res) => {
  try {
    const certificateId = normalizeCertificateId(req.params.id);
    const payload = decodeCertificateId(certificateId);

    if (!payload) {
      return res.status(200).json({
        success: true,
        data: { valid: false, reason: "Invalid certificate ID." },
      });
    }
    if (!ensureDb(res)) return;

    const certificate = await Certificate.findOne({
      $or: [{ certificateId }, { displayId: certificateId }],
    });
    if (!certificate || !certificate.valid) {
      return res.status(200).json({
        success: true,
        data: {
          valid: false,
          reason: certificate?.revokedAt
            ? "This certificate has been revoked."
            : "No certificate found for this ID.",
        },
      });
    }

    await ensureDisplayId(certificate);

    return res.status(200).json({
      success: true,
      data: {
        valid: true,
        certificate: {
          certificateId: certificate.certificateId,
          displayId: certificate.displayId,
          learnerName: certificate.learnerName,
          courseTitle: certificate.courseTitle,
          instructorName: certificate.instructorName,
          instructorSignature: await instructorSignatureFor(certificate),
          completionDate: certificate.completionDate || certificate.issuedAt,
          quizScore: certificate.quizScore,
          progressPercent: certificate.progressPercent,
          issuedAt: certificate.issuedAt,
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Repair endpoint: re-checks every enrolled course and issues any certificate
// that an older progress record should have received. Safe to call repeatedly.
export const issueMyCertificates = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const progressRecords = await CourseProgress.find({ userId }).select(
      "courseId"
    );
    const issued = [];

    for (const record of progressRecords) {
      const updated = await maybeIssueCertificate(userId, record.courseId);
      if (updated?.certificateId) issued.push(updated.certificateId);
    }

    return res.status(200).json({
      success: true,
      message: issued.length
        ? `Issued ${issued.length} certificate${issued.length === 1 ? "" : "s"}`
        : "No new certificates to issue",
      data: { issued },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Signed-in learner: all certificates they have earned.
export const getMyCertificates = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const certificates = await Certificate.find({ userId })
      .sort({ issuedAt: -1 })
      .select("-__v");
    await Promise.all(certificates.map(ensureDisplayId));

    return res.status(200).json({
      success: true,
      data: { certificates },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Generates a PDF on demand; no binary certificate data is stored in MongoDB.
export const downloadCertificatePdf = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const certificateId = normalizeCertificateId(req.params.id);
    const certificate = await Certificate.findOne({
      $or: [{ certificateId }, { displayId: certificateId }],
    });
    if (!certificate || !certificate.valid) {
      return res.status(404).json({ success: false, message: "Certificate not found" });
    }
    if (role !== "admin" && String(certificate.userId) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "You can only download your own certificates.",
      });
    }
    const instructorSignature = await instructorSignatureFor(certificate);
    const pdf = await generateCertificatePdf(certificate, instructorSignature);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="growgar-certificate-${certificate.displayId || certificate.certificateId}.pdf"`
    );
    return res.send(pdf);
  } catch (error) {
    console.error("Download certificate error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
