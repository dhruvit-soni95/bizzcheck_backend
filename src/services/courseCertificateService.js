
import fs from "fs";
import path from "path";
import crypto from "crypto";
import PDFDocument from "pdfkit";

const uploadRoot = path.resolve(process.cwd(), "uploads");
const certificateDirectory = path.join(
  uploadRoot,
  "certificates"
);

fs.mkdirSync(certificateDirectory, { recursive: true });

const BRAND_DARK = "#10383A";
const BRAND_GREEN = "#29945F";
const BRAND_GOLD = "#B8860B";
const BRAND_TEXT = "#263238";
const BRAND_MUTED = "#687779";

const escapeFileName = (value) => {
  return String(value || "certificate")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "certificate";
};

const formatDate = (value) => {
  const date = new Date(value || Date.now());

  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString("en-IN");
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

const safeText = (value, fallback = "") => {
  if (value === undefined || value === null) {
    return fallback;
  }

  return String(value);
};

const getSafeImagePath = (imagePath) => {
  if (!imagePath) {
    return null;
  }

  const normalized = String(imagePath).trim();

  if (/^https?:\/\//i.test(normalized)) {
    return null;
  }

  const resolved = path.resolve(
    process.cwd(),
    normalized
  );

  const allowedRoots = [
    path.resolve(process.cwd(), "uploads"),
  ];

  const isAllowed = allowedRoots.some(
    (root) =>
      resolved.startsWith(`${root}${path.sep}`) ||
      resolved === root
  );

  if (!isAllowed || !fs.existsSync(resolved)) {
    return null;
  }

  return resolved;
};

const drawCertificateBorder = (doc) => {
  const width = doc.page.width;
  const height = doc.page.height;

  doc
    .lineWidth(3)
    .strokeColor(BRAND_DARK)
    .rect(24, 24, width - 48, height - 48)
    .stroke();

  doc
    .lineWidth(1)
    .strokeColor(BRAND_GOLD)
    .rect(33, 33, width - 66, height - 66)
    .stroke();

  doc
    .lineWidth(1)
    .strokeColor("#D8E6DE")
    .rect(43, 43, width - 86, height - 86)
    .stroke();
};

const drawLogo = (doc, logoPath) => {
  if (logoPath) {
    try {
      doc.image(logoPath, 360, 55, {
        fit: [90, 55],
        align: "center",
        valign: "center",
      });

      return;
    } catch {
      // Continue with text branding if the image cannot be loaded.
    }
  }

  doc
    .font("Helvetica-Bold")
    .fontSize(22)
    .fillColor(BRAND_DARK)
    .text("BIZZCHECK", 0, 62, {
      align: "center",
    });

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor(BRAND_GREEN)
    .text("AUDIT. ASSURE. GROW.", 0, 88, {
      align: "center",
      characterSpacing: 1.5,
    });
};

const drawWatermark = (doc) => {
  doc.save();

  doc
    .rotate(-25, {
      origin: [doc.page.width / 2, doc.page.height / 2],
    })
    .font("Helvetica-Bold")
    .fontSize(66)
    .fillColor("#E8EFEB")
    .opacity(0.3)
    .text("BIZZCHECK", 0, 225, {
      align: "center",
      width: doc.page.width,
    });

  doc.restore();
};

const drawSignature = (
  doc,
  signatureName,
  signatureTitle
) => {
  const centerX = doc.page.width / 2;

  doc
    .moveTo(centerX - 115, 460)
    .lineTo(centerX + 115, 460)
    .lineWidth(1)
    .strokeColor("#AAB9B0")
    .stroke();

  doc
    .font("Helvetica-Bold")
    .fontSize(12)
    .fillColor(BRAND_DARK)
    .text(signatureName || "Authorized Signatory", 0, 467, {
      align: "center",
    });

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor(BRAND_MUTED)
    .text(signatureTitle || "Bizzcheck", 0, 485, {
      align: "center",
    });
};

export const generateCourseCertificatePdf = async ({
  certificateNumber,
  verificationCode,
  studentName,
  studentEmail,
  courseTitle,
  completedAt = new Date(),
  certificateSettings = {},
} = {}) => {
  if (!studentName || !studentEmail || !courseTitle) {
    throw new Error(
      "Student name, student email, and course title are required."
    );
  }

  const finalCertificateNumber =
    certificateNumber ||
    `BIZZ-COURSE-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const finalVerificationCode =
    verificationCode ||
    crypto.randomBytes(8).toString("hex").toUpperCase();

  const fileName = `${escapeFileName(finalCertificateNumber)}.pdf`;

  const filePath = path.join(
    certificateDirectory,
    fileName
  );

  const logoPath = getSafeImagePath(
    certificateSettings.logoUrl
  );

  const title = safeText(
    certificateSettings.title,
    "CERTIFICATE OF COMPLETION"
  );

  const subtitle = safeText(
    certificateSettings.subtitle,
    "This certificate is proudly presented to"
  );

  const organizationName = safeText(
    certificateSettings.organizationName,
    "Bizzcheck"
  );

  const signatureName = safeText(
    certificateSettings.signatureName,
    "Authorized Signatory"
  );

  const signatureTitle = safeText(
    certificateSettings.signatureTitle,
    "Bizzcheck"
  );

  const validityMonths = Number(
    certificateSettings.validityPeriodMonths || 0
  );

  const completedDate = new Date(completedAt);

  if (Number.isNaN(completedDate.getTime())) {
    throw new Error("Invalid course completion date.");
  }

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margins: {
        top: 55,
        bottom: 55,
        left: 60,
        right: 60,
      },
      autoFirstPage: true,
      bufferPages: true,
      info: {
        Title: title,
        Author: organizationName,
        Subject: `Course completion certificate for ${studentName}`,
        Creator: "Bizzcheck Course Certification",
      },
    });

    const output = fs.createWriteStream(filePath);

    output.on("finish", resolve);

    output.on("error", reject);

    doc.on("error", reject);

    doc.pipe(output);

    drawCertificateBorder(doc);
    drawWatermark(doc);
    drawLogo(doc, logoPath);

    doc
      .font("Helvetica-Bold")
      .fontSize(27)
      .fillColor(BRAND_DARK)
      .text(title, 0, 125, {
        align: "center",
        width: doc.page.width,
        characterSpacing: 1,
      });

    doc
      .font("Helvetica")
      .fontSize(13)
      .fillColor(BRAND_MUTED)
      .text(subtitle, 0, 170, {
        align: "center",
        width: doc.page.width,
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(34)
      .fillColor(BRAND_GREEN)
      .text(studentName, 70, 207, {
        align: "center",
        width: doc.page.width - 140,
        ellipsis: true,
      });

    doc
      .moveTo(180, 255)
      .lineTo(doc.page.width - 180, 255)
      .lineWidth(1)
      .strokeColor(BRAND_GOLD)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(13)
      .fillColor(BRAND_TEXT)
      .text(
        "has successfully completed the course",
        0,
        272,
        {
          align: "center",
          width: doc.page.width,
        }
      );

    doc
      .font("Helvetica-Bold")
      .fontSize(21)
      .fillColor(BRAND_DARK)
      .text(courseTitle, 90, 306, {
        align: "center",
        width: doc.page.width - 180,
        ellipsis: true,
      });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BRAND_MUTED)
      .text(
        `Student email: ${studentEmail}`,
        0,
        350,
        {
          align: "center",
          width: doc.page.width,
        }
      );

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BRAND_MUTED)
      .text(
        `Completion date: ${formatDate(completedDate)}`,
        0,
        369,
        {
          align: "center",
          width: doc.page.width,
        }
      );

    drawSignature(
      doc,
      signatureName,
      signatureTitle
    );

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(BRAND_MUTED)
      .text(
        `Certificate No: ${finalCertificateNumber}`,
        65,
        515,
        {
          width: 300,
          align: "left",
        }
      );

    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(BRAND_MUTED)
      .text(
        `Verification Code: ${finalVerificationCode}`,
        65,
        529,
        {
          width: 300,
          align: "left",
        }
      );

    if (validityMonths > 0) {
      const validUntil = new Date(completedDate);
      validUntil.setMonth(
        validUntil.getMonth() + validityMonths
      );

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(BRAND_MUTED)
        .text(
          `Valid until: ${formatDate(validUntil)}`,
          0,
          515,
          {
            align: "center",
            width: doc.page.width,
          }
        );
    }

    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(BRAND_GREEN)
      .text(organizationName, 0, 535, {
        align: "right",
        width: doc.page.width - 65,
      });

    doc.end();
  });

  return {
    success: true,
    filePath,
    fileName,
    certificateNumber: finalCertificateNumber,
    verificationCode: finalVerificationCode,
    completedAt: completedDate,
    fileSize: (await fs.promises.stat(filePath)).size,
  };
};

export const deleteCourseCertificatePdf = async (filePath) => {
  if (!filePath) {
    return {
      success: true,
      deleted: false,
    };
  }

  const resolvedPath = path.resolve(filePath);

  if (
    !resolvedPath.startsWith(
      `${certificateDirectory}${path.sep}`
    )
  ) {
    throw new Error(
      "Invalid certificate file path."
    );
  }

  try {
    await fs.promises.unlink(resolvedPath);

    return {
      success: true,
      deleted: true,
    };
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        success: true,
        deleted: false,
      };
    }

    throw error;
  }
};

export const getCourseCertificateFile = async (filePath) => {
  if (!filePath) {
    throw new Error("Certificate file path is required.");
  }

  const resolvedPath = path.resolve(filePath);

  if (
    !resolvedPath.startsWith(
      `${certificateDirectory}${path.sep}`
    )
  ) {
    throw new Error("Invalid certificate file path.");
  }

  const stat = await fs.promises.stat(resolvedPath);

  if (!stat.isFile()) {
    throw new Error("Certificate PDF was not found.");
  }

  return {
    filePath: resolvedPath,
    fileName: path.basename(resolvedPath),
    fileSize: stat.size,
  };
};

export default {
  generateCourseCertificatePdf,
  deleteCourseCertificatePdf,
  getCourseCertificateFile,
};
