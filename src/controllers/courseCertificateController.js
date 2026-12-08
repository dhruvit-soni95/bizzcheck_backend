
import mongoose from "mongoose";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";

import Course from "../models/Course.js";
import CourseEnrollment from "../models/CourseEnrollment.js";
import Certificate from "../models/Certificate.js";

const validObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const getAuthUser = (req) => req.user || req.admin || null;

const getAuthUserId = (req) => {
  const user = getAuthUser(req);
  return user?._id || user?.id || null;
};

const getStudentEmail = (req) =>
  normalizeEmail(
    req.body.studentEmail ||
    req.query.studentEmail ||
    getAuthUser(req)?.email
  );

const getRequiredLessons = (course) => {
  const lessons = [];

  for (const module of course.modules || []) {
    for (const lesson of module.lessons || []) {
      if (lesson.isRequired !== false) {
        lessons.push({
          moduleId: module._id,
          lessonId: lesson._id,
          title: lesson.title,
        });
      }
    }
  }

  return lessons;
};

const generateCertificateNumber = () =>
  `BIZZ-CERT-${new Date().getFullYear()}-${crypto
    .randomBytes(4)
    .toString("hex")
    .toUpperCase()}`;

const generateVerificationCode = () =>
  crypto.randomBytes(16).toString("hex").toUpperCase();

const createCertificatePdf = ({
  certificate,
  course,
  studentName,
  completedAt,
  outputPath,
}) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margins: {
        top: 45,
        bottom: 45,
        left: 55,
        right: 55,
      },
      info: {
        Title: `Certificate of Completion - ${course.title}`,
        Author: "Bizzcheck",
        Subject: "Course Completion Certificate",
      },
    });

    const stream = fs.createWriteStream(outputPath);

    stream.on("finish", resolve);
    stream.on("error", reject);
    doc.on("error", reject);

    doc.pipe(stream);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;

    doc.rect(0, 0, pageWidth, pageHeight).fill("#ffffff");

    doc
      .lineWidth(8)
      .strokeColor("#B8860B")
      .rect(20, 20, pageWidth - 40, pageHeight - 40)
      .stroke();

    doc
      .lineWidth(1.5)
      .strokeColor("#996515")
      .rect(31, 31, pageWidth - 62, pageHeight - 62)
      .stroke();

    // Brand logo (image only, no text beside it).
    const logoPath = fileURLToPath(new URL("../assets/logo-transparent.png", import.meta.url));
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, (pageWidth - 200) / 2, 40, { fit: [200, 80], align: "center", valign: "center" });
    } else {
      doc
        .fillColor("#174C45")
        .font("Helvetica-Bold")
        .fontSize(29)
        .text("BIZZCHECK", 0, 72, { align: "center", characterSpacing: 2 });
    }

    doc
      .fillColor("#B8860B")
      .font("Helvetica-Bold")
      .fontSize(27)
      .text("CERTIFICATE OF COMPLETION", 45, 145, {
        align: "center",
      });

    doc
      .fillColor("#555555")
      .font("Helvetica")
      .fontSize(14)
      .text("This certificate is proudly presented to", 45, 200, {
        align: "center",
      });

    doc
      .fillColor("#174C45")
      .font("Helvetica-Bold")
      .fontSize(31)
      .text(studentName, 55, 237, {
        align: "center",
        width: pageWidth - 110,
      });

    doc
      .moveTo(170, 282)
      .lineTo(pageWidth - 170, 282)
      .lineWidth(1)
      .strokeColor("#B8860B")
      .stroke();

    doc
      .fillColor("#555555")
      .font("Helvetica")
      .fontSize(14)
      .text("for successfully completing the course", 45, 304, {
        align: "center",
      });

    doc
      .fillColor("#174C45")
      .font("Helvetica-Bold")
      .fontSize(21)
      .text(course.title, 65, 335, {
        align: "center",
        width: pageWidth - 130,
      });

    doc
      .fillColor("#555555")
      .font("Helvetica")
      .fontSize(11)
      .text(
        `Completed on ${new Date(completedAt).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        })}`,
        45,
        385,
        { align: "center" }
      );

    doc
      .fillColor("#777777")
      .font("Helvetica")
      .fontSize(9)
      .text(
        `Certificate No: ${certificate.certificateNumber}`,
        55,
        pageHeight - 100
      );

    doc
      .fillColor("#777777")
      .font("Helvetica")
      .fontSize(9)
      .text(
        `Verification Code: ${certificate.verificationCode}`,
        55,
        pageHeight - 83
      );

    doc
      .moveTo(pageWidth - 230, pageHeight - 105)
      .lineTo(pageWidth - 75, pageHeight - 105)
      .lineWidth(1)
      .strokeColor("#B8860B")
      .stroke();

    doc
      .fillColor("#174C45")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text(
        course.certificateSettings?.signatureName || "Bizzcheck",
        pageWidth - 230,
        pageHeight - 94,
        {
          width: 155,
          align: "center",
        }
      );

    doc
      .fillColor("#777777")
      .font("Helvetica")
      .fontSize(8)
      .text(
        course.certificateSettings?.signatureTitle || "Authorized Signatory",
        pageWidth - 230,
        pageHeight - 78,
        {
          width: 155,
          align: "center",
        }
      );

    doc.end();
  });

const sendCertificateEmail = async ({
  email,
  studentName,
  courseTitle,
  certificateNumber,
  pdfPath,
}) => {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM,
  } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("SMTP email settings are not configured.");
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT || 587) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    // Fail fast if the mail server is unreachable, so the learner still
    // gets the certificate straight away.
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });

  return transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to: email,
    subject: `Your Bizzcheck Course Certificate - ${courseTitle}`,
    text: `Dear ${studentName},

Congratulations on successfully completing "${courseTitle}".

Your certificate is attached to this email.

Certificate Number: ${certificateNumber}

Thank you for learning with Bizzcheck.

Bizzcheck
Audit. Assure. Grow.`,
    html: `
      <div style="font-family:Arial,sans-serif;color:#333;line-height:1.6">
        <h2 style="color:#174C45">Congratulations, ${studentName}!</h2>
        <p>You have successfully completed <strong>${courseTitle}</strong>.</p>
        <p>Your personalized course completion certificate is attached to this email.</p>
        <p><strong>Certificate Number:</strong> ${certificateNumber}</p>
        <p>Thank you for learning with Bizzcheck.</p>
        <p style="color:#174C45"><strong>BIZZCHECK</strong><br/>Audit. Assure. Grow.</p>
      </div>
    `,
    attachments: [
      {
        filename: `${certificateNumber}.pdf`,
        path: pdfPath,
        contentType: "application/pdf",
      },
    ],
  });
};

export const generateCourseCertificate = async (req, res) => {
  let pdfPath = null;

  try {
    const enrollmentId = req.params.enrollmentId || req.body.enrollmentId;

    if (!validObjectId(enrollmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enrollment ID.",
      });
    }

    const enrollment = await CourseEnrollment.findById(enrollmentId);

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Course enrollment not found.",
      });
    }

    const studentEmail = getStudentEmail(req) || normalizeEmail(enrollment.studentEmail);
    const userId = getAuthUserId(req);

    const isOwner =
      studentEmail === normalizeEmail(enrollment.studentEmail) ||
      (userId && String(enrollment.user || "") === String(userId));

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to request this certificate.",
      });
    }

    if (
      !["active", "completed"].includes(enrollment.status) ||
      !["successful", "not_required"].includes(enrollment.paymentStatus)
    ) {
      return res.status(403).json({
        success: false,
        message: "You must have an active course enrollment to receive a certificate.",
      });
    }

    const course = await Course.findById(enrollment.course);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    if (!course.certificateAvailable) {
      return res.status(400).json({
        success: false,
        message: "A certificate is not enabled for this course.",
      });
    }

    const requiredLessons = getRequiredLessons(course);

    if (requiredLessons.length === 0) {
      return res.status(400).json({
        success: false,
        message: "This course does not contain any required lessons.",
      });
    }

    const completedLessonIds = new Set(
      (enrollment.lessonProgress || [])
        .filter((item) => item.completed)
        .map((item) => String(item.lessonId))
    );

    const incompleteLessons = requiredLessons.filter(
      (lesson) => !completedLessonIds.has(String(lesson.lessonId))
    );

    const completionPercentage = Math.round(
      ((requiredLessons.length - incompleteLessons.length) /
        requiredLessons.length) *
        100
    );

    if (incompleteLessons.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Complete all required lessons before requesting your certificate.",
        data: {
          completedLessons: requiredLessons.length - incompleteLessons.length,
          totalRequiredLessons: requiredLessons.length,
          percentage: completionPercentage,
          incompleteLessons: incompleteLessons.map((lesson) => ({
            lessonId: lesson.lessonId,
            title: lesson.title,
          })),
        },
      });
    }

    if (!enrollment.studentName || !studentEmail) {
      return res.status(400).json({
        success: false,
        message: "Student name and email are required for certificate generation.",
      });
    }

    enrollment.status = "completed";
    enrollment.completedAt = enrollment.completedAt || new Date();
    enrollment.progress.totalRequiredLessons = requiredLessons.length;
    enrollment.progress.completedLessons = requiredLessons.length;
    enrollment.progress.percentage = 100;

    await enrollment.save();

    let certificate = await Certificate.findOne({
      certificateType: "course",
      courseEnrollment: enrollment._id,
    });

    if (certificate) {
      return res.status(200).json({
        success: true,
        message: "Your certificate has already been generated.",
        data: {
          certificateId: certificate._id,
          certificateNumber: certificate.certificateNumber,
          verificationCode: certificate.verificationCode,
          pdf: certificate.pdf || null,
          emailSent: Boolean(certificate.emailDelivery?.sent),
          email: certificate.emailDelivery?.sentTo || studentEmail,
        },
      });
    }

    const certificateNumber = generateCertificateNumber();
    const verificationCode = generateVerificationCode();
    const completedAt = enrollment.completedAt || new Date();

    certificate = new Certificate({
      certificateType: "course",
      course: course._id,
      courseEnrollment: enrollment._id,
      courseTitle: course.title,
      student: enrollment.user || undefined,
      studentName: enrollment.studentName,
      studentEmail,
      completedAt,
      certificateNumber,
      verificationCode,
      title:
        course.certificateSettings?.title ||
        course.certificateName ||
        "Certificate of Completion",
      subtitle:
        course.certificateSettings?.subtitle ||
        "Course Completion Certificate",
      statement: `This certificate is proudly presented to ${enrollment.studentName} for successfully completing ${course.title}.`,
      issueDate: new Date(),
      status: "issued",
      emailDelivery: {
        sent: false,
        sentTo: studentEmail,
      },
      metadata: {
        courseId: String(course._id),
        enrollmentId: String(enrollment._id),
      },
    });

    await certificate.save();

    const certificateDirectory = path.join(
      process.cwd(),
      "uploads",
      "certificates"
    );

    await fs.promises.mkdir(certificateDirectory, {
      recursive: true,
    });

    pdfPath = path.join(
      certificateDirectory,
      `${certificate.certificateNumber}.pdf`
    );

    await createCertificatePdf({
      certificate,
      course,
      studentName: enrollment.studentName,
      completedAt,
      outputPath: pdfPath,
    });

    const relativePdfPath = `/uploads/certificates/${path.basename(pdfPath)}`;

    // "pdf" is a nested object in the schema, so set its fields directly.
    certificate.set("pdf.generated", true);
    certificate.set("pdf.fileName", `${certificate.certificateNumber}.pdf`);
    certificate.set("pdf.fileUrl", relativePdfPath);
    certificate.set("pdf.storageProvider", "local");
    certificate.set("pdf.generatedAt", new Date());

    if (Certificate.schema.path("pdfUrl")) {
      certificate.set("pdfUrl", relativePdfPath);
    }

    if (Certificate.schema.path("pdfFileName")) {
      certificate.set(
        "pdfFileName",
        `${certificate.certificateNumber}.pdf`
      );
    }

    await certificate.save();

    enrollment.certificate = certificate._id;
    enrollment.certificateIssued = true;
    enrollment.certificateIssuedAt = new Date();
    enrollment.certificateEmailSent = false;

    await enrollment.save();

    let emailSent = false;
    let emailError = null;

    try {
      const emailResult = await sendCertificateEmail({
        email: studentEmail,
        studentName: enrollment.studentName,
        courseTitle: course.title,
        certificateNumber: certificate.certificateNumber,
        pdfPath,
      });

      emailSent = true;

      certificate.emailDelivery = {
        sent: true,
        sentTo: studentEmail,
        sentAt: new Date(),
        messageId: emailResult.messageId || null,
        lastError: null,
      };

      enrollment.certificateEmailSent = true;
      enrollment.certificateEmailSentAt = new Date();

      await Promise.all([
        certificate.save(),
        enrollment.save(),
      ]);
    } catch (emailErrorCaught) {
      emailError = emailErrorCaught.message;

      certificate.emailDelivery = {
        sent: false,
        sentTo: studentEmail,
        sentAt: null,
        messageId: null,
        lastError: emailError,
      };

      await certificate.save();
    }

    return res.status(201).json({
      success: true,
      message: emailSent
        ? "Certificate generated and emailed successfully."
        : "Certificate generated successfully, but the email could not be sent.",
      data: {
        certificateId: certificate._id,
        certificateNumber: certificate.certificateNumber,
        verificationCode: certificate.verificationCode,
        pdf: relativePdfPath,
        emailSent,
        email: studentEmail,
        emailError,
        completedAt,
      },
    });
  } catch (error) {
    console.error("generateCourseCertificate error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate course certificate.",
      error: error.message,
    });
  }
};

export const getMyCourseCertificate = async (req, res) => {
  try {
    const enrollmentId = req.params.enrollmentId;

    if (!validObjectId(enrollmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enrollment ID.",
      });
    }

    const enrollment = await CourseEnrollment.findById(enrollmentId);

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found.",
      });
    }

    const studentEmail = getStudentEmail(req);
    const userId = getAuthUserId(req);

    const isOwner =
      studentEmail === normalizeEmail(enrollment.studentEmail) ||
      (userId && String(enrollment.user || "") === String(userId));

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this certificate.",
      });
    }

    const certificate = await Certificate.findOne({
      certificateType: "course",
      courseEnrollment: enrollment._id,
    });

    if (!certificate) {
      return res.status(404).json({
        success: false,
        message: "Certificate has not been generated yet.",
      });
    }

    return res.status(200).json({
      success: true,
      data: certificate,
    });
  } catch (error) {
    console.error("getMyCourseCertificate error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch certificate.",
      error: error.message,
    });
  }
};

export const resendCourseCertificateEmail = async (req, res) => {
  try {
    const enrollmentId = req.params.enrollmentId;

    if (!validObjectId(enrollmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid enrollment ID.",
      });
    }

    const enrollment = await CourseEnrollment.findById(enrollmentId);

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found.",
      });
    }

    const studentEmail = getStudentEmail(req);
    const userId = getAuthUserId(req);

    const isOwner =
      studentEmail === normalizeEmail(enrollment.studentEmail) ||
      (userId && String(enrollment.user || "") === String(userId));

    if (!isOwner) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to request this email.",
      });
    }

    const certificate = await Certificate.findOne({
      certificateType: "course",
      courseEnrollment: enrollment._id,
    });

    if (!certificate) {
      return res.status(404).json({
        success: false,
        message: "Certificate has not been generated yet.",
      });
    }

    const pdfUrl = certificate.pdf?.url || certificate.pdfUrl;

    if (!pdfUrl) {
      return res.status(404).json({
        success: false,
        message: "Certificate PDF path was not found.",
      });
    }

    const pdfFileName = path.basename(pdfUrl);
    const pdfPath = path.join(
      process.cwd(),
      "uploads",
      "certificates",
      pdfFileName
    );

    if (!fs.existsSync(pdfPath)) {
      return res.status(404).json({
        success: false,
        message: "Certificate PDF file is missing from the server.",
      });
    }

    const course = await Course.findById(enrollment.course);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found.",
      });
    }

    const emailResult = await sendCertificateEmail({
      email: normalizeEmail(enrollment.studentEmail),
      studentName: enrollment.studentName,
      courseTitle: course.title,
      certificateNumber: certificate.certificateNumber,
      pdfPath,
    });

    certificate.emailDelivery = {
      sent: true,
      sentTo: normalizeEmail(enrollment.studentEmail),
      sentAt: new Date(),
      messageId: emailResult.messageId || null,
      lastError: null,
    };

    enrollment.certificateEmailSent = true;
    enrollment.certificateEmailSentAt = new Date();

    await Promise.all([
      certificate.save(),
      enrollment.save(),
    ]);

    return res.status(200).json({
      success: true,
      message: "Certificate email sent successfully.",
      data: {
        certificateId: certificate._id,
        email: enrollment.studentEmail,
        emailSent: true,
      },
    });
  } catch (error) {
    console.error("resendCourseCertificateEmail error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to resend certificate email.",
      error: error.message,
    });
  }
};

export default {
  generateCourseCertificate,
  getMyCourseCertificate,
  resendCourseCertificateEmail,
};
