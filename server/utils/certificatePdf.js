import PDFDocument from "pdfkit";

// Generates the certificate on demand rather than storing binary data in
// MongoDB. Helvetica ships with PDFKit, so no font files are needed.
export function generateCertificatePdf(certificate) {
  return new Promise((resolve, reject) => {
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
      .text(certificate.studentName || "Learner", 60, 225, {
        align: "center",
        width: width - 120,
      });

    doc.moveTo(width / 2 - 180, 280).lineTo(width / 2 + 180, 280)
      .lineWidth(1).stroke("#94a3b8");

    doc.font("Helvetica").fontSize(15).fillColor("#475569")
      .text("for successfully completing the course", 0, 300, { align: "center", width });

    doc.font("Helvetica-Bold").fontSize(26).fillColor("#0f766e")
      .text(certificate.courseName || "Course", 60, 340, {
        align: "center",
        width: width - 120,
      });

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

    doc.font("Helvetica").fontSize(13).fillColor("#475569")
      .text(`Instructor: ${certificate.instructorName || "Growgar Instructor"}`, 0, 405, {
        align: "center",
        width,
      });
    doc.text(`Completed on ${issued}`, 0, 428, { align: "center", width });

    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a")
      .text("Certificate ID", 0, height - 118, { align: "center", width });
    doc.font("Helvetica").fontSize(11).fillColor("#475569")
      .text(certificate.certificateId || "", 0, height - 98, { align: "center", width });
    doc.font("Helvetica").fontSize(10).fillColor("#64748b")
      .text("Verify at /verify-certificate", 0, height - 76, { align: "center", width });

    doc.end();
  });
}
