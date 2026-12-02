import PDFDocument from "pdfkit";

// PDFKit embeds JPEG and PNG only. Anything else (GIF/WEBP) or a file we
// cannot download is simply left off the certificate instead of failing the
// whole download.
const SUPPORTED_MIME = ["image/jpeg", "image/jpg", "image/png"];
const SUPPORTED_MAGIC = [
  [0xff, 0xd8, 0xff], // JPEG
  [0x89, 0x50, 0x4e, 0x47], // PNG
];

const isSupportedImage = (source, buffer = null) => {
  const mime = /^data:image\/([\w+-]+)[;,]/i.exec(source)?.[1]?.toLowerCase();
  if (mime) return SUPPORTED_MIME.includes(`image/${mime}`);
  if (!buffer || buffer.length < 4) return false;
  return SUPPORTED_MAGIC.some((bytes) =>
    bytes.every((byte, position) => buffer[position] === byte)
  );
};

// Resolves the instructor's signature photograph for embedding. Inline data
// URIs go straight to PDFKit; remote images are downloaded with a short
// timeout. Anything unreadable simply leaves the certificate without a
// signature instead of failing the whole download.
const loadSignature = async (signature) => {
  if (typeof signature !== "string" || !signature.trim()) return null;
  const source = signature.trim();

  if (source.startsWith("data:image/")) {
    return isSupportedImage(source) ? source : null;
  }
  if (/^https?:\/\//i.test(source)) {
    try {
      const response = await fetch(source, {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return null;
      const buffer = Buffer.from(await response.arrayBuffer());
      return isSupportedImage(source, buffer) ? buffer : null;
    } catch {
      return null;
    }
  }
  return null;
};

// Renders the certificate. `signature` is an already-validated image source
// (data URI or buffer). Resolves with null when the image could not be
// embedded: a decode failure leaves an unfinished PDF object behind, so the
// caller rebuilds the document without the signature.
const renderPdf = (certificate, signature) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 0 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const width = doc.page.width;
    const height = doc.page.height;

    doc.rect(0, 0, width, height).fill("#f8fafc");
    doc.rect(28, 28, width - 56, height - 56).lineWidth(2).stroke("#0f766e");
    doc.rect(38, 38, width - 76, height - 76).lineWidth(1).stroke("#cbd5e1");

    doc.font("Helvetica-Bold").fontSize(30).fillColor("#0f172a")
      .text("GROWGAR", 0, 78, { align: "center", width });
    doc.font("Helvetica").fontSize(12).fillColor("#475569")
      .text("CERTIFICATE OF COMPLETION", 0, 120, { align: "center", width, characterSpacing: 3 });

    doc.font("Helvetica").fontSize(16).fillColor("#475569")
      .text("This certificate is proudly presented to", 0, 180, { align: "center", width });

    doc.font("Helvetica-Bold").fontSize(36).fillColor("#0f172a")
      .text(certificate.learnerName || certificate.studentName || "Learner", 60, 225, {
        align: "center",
        width: width - 120,
      });

    doc.moveTo(width / 2 - 180, 280).lineTo(width / 2 + 180, 280)
      .lineWidth(1).stroke("#94a3b8");

    doc.font("Helvetica").fontSize(15).fillColor("#475569")
      .text("for successfully completing the course", 0, 300, { align: "center", width });

    doc.font("Helvetica-Bold").fontSize(26).fillColor("#0f766e")
      .text(certificate.courseTitle || certificate.courseName || "Course", 60, 340, {
        align: "center",
        width: width - 120,
      });

    // The instructor's signature sits directly above their name. It is scaled
    // into a fixed box and anchored to the bottom so the text below keeps its
    // position regardless of the image's aspect ratio.
    if (signature) {
      try {
        doc.image(signature, width / 2 - 85, 376, {
          fit: [170, 40],
          align: "center",
          valign: "bottom",
        });
      } catch (error) {
        console.warn("Certificate signature skipped:", error.message);
        doc.destroy();
        return resolve(null);
      }
    }

    const issued = certificate.completionDate
      ? new Date(certificate.completionDate).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : new Date().toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        });

    const instructorY = signature ? 422 : 405;
    doc.font("Helvetica").fontSize(13).fillColor("#475569")
      .text(
        `Instructor: ${certificate.instructorName || "Growgar Instructor"}`,
        0,
        instructorY,
        { align: "center", width }
      );
    doc.text(`Completed on ${issued}`, 0, instructorY + 23, { align: "center", width });

    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a")
      .text("Certificate ID", 0, height - 118, { align: "center", width });
    doc.font("Helvetica").fontSize(11).fillColor("#475569")
      .text(certificate.displayId || certificate.certificateId || "", 0, height - 98, {
        align: "center",
        width,
      });
    doc.font("Helvetica").fontSize(10).fillColor("#64748b")
      .text("Verify at /verify-certificate", 0, height - 76, { align: "center", width });

    doc.end();
  });

// Generates the certificate on demand rather than storing binary data in
// MongoDB. Helvetica ships with PDFKit, so no font files are needed. The
// second argument is the instructor's signature photograph (data URI or URL).
export async function generateCertificatePdf(
  certificate,
  instructorSignature = ""
) {
  const signature = await loadSignature(instructorSignature);
  if (signature) {
    const withSignature = await renderPdf(certificate, signature);
    if (withSignature) return withSignature;
  }
  return renderPdf(certificate, null);
}
