
import nodemailer from "nodemailer";
import fs from "fs/promises";
import path from "path";

const SMTP_HOST = process.env.SMTP_HOST || "";
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);

const SMTP_SECURE =
  String(process.env.SMTP_SECURE || "false").toLowerCase() === "true";

const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";

const EMAIL_FROM =
  process.env.EMAIL_FROM ||
  SMTP_USER ||
  "Bizzcheck <noreply@bizzcheck.in>";

const EMAIL_REPLY_TO =
  process.env.EMAIL_REPLY_TO || SMTP_USER || "";

const BRAND_NAME = "BIZZCHECK";
const BRAND_TAGLINE = "Audit. Assure. Grow.";

const BRAND_DARK = "#10383A";
const BRAND_GREEN = "#29945F";
const BRAND_LIGHT = "#EAF6EF";
const BRAND_TEXT = "#263238";
const BRAND_MUTED = "#687779";

let transporter = null;

const asText = (value, fallback = "") => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.businessName ||
      value.fullName ||
      fallback
    );
  }

  return String(value);
};

const escapeHtml = (value) => {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

const formatDate = (value) => {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getEmailAddress = (value) => {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value.trim();
  }

  return String(
    value.email ||
    value.contactEmail ||
    ""
  ).trim();
};

const isValidEmail = (email) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    String(email || "").trim()
  );
};

const getTransporter = () => {
  if (transporter) {
    return transporter;
  }

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error(
      "Email service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in your backend .env file."
    );
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });

  return transporter;
};

const buildEmailLayout = ({
  heading,
  badge,
  greeting,
  body,
  summary,
  footerMessage,
}) => {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="
  margin:0;
  padding:0;
  background:#F3F6F5;
  font-family:Arial,Helvetica,sans-serif;
  color:${BRAND_TEXT};
">
  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    style="background:#F3F6F5;padding:28px 10px;"
  >
    <tr>
      <td align="center">
        <table
          role="presentation"
          width="600"
          cellspacing="0"
          cellpadding="0"
          style="
            width:100%;
            max-width:600px;
            background:#FFFFFF;
            border-radius:12px;
            overflow:hidden;
          "
        >
          <tr>
            <td style="
              background:${BRAND_DARK};
              padding:30px 32px;
              text-align:left;
            ">
              <div style="
                color:#FFFFFF;
                font-size:27px;
                font-weight:700;
                letter-spacing:1px;
              ">
                ${BRAND_NAME}
              </div>
              <div style="
                margin-top:7px;
                color:#BCE8D0;
                font-size:11px;
                letter-spacing:2px;
              ">
                ${BRAND_TAGLINE}
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:32px;">
              <div style="
                display:inline-block;
                background:${BRAND_LIGHT};
                color:${BRAND_GREEN};
                padding:8px 12px;
                border-radius:5px;
                font-size:11px;
                font-weight:700;
              ">
                ${escapeHtml(badge)}
              </div>

              <h1 style="
                margin:20px 0 14px;
                color:${BRAND_DARK};
                font-size:25px;
                line-height:1.3;
              ">
                ${escapeHtml(heading)}
              </h1>

              ${greeting}

              ${body}

              ${summary || ""}
            </td>
          </tr>

          <tr>
            <td style="
              background:#F7FAF8;
              border-top:1px solid #E4ECE7;
              padding:23px 32px;
              text-align:center;
            ">
              <div style="
                color:${BRAND_DARK};
                font-size:13px;
                font-weight:700;
              ">
                ${BRAND_NAME}
              </div>

              <div style="
                margin-top:7px;
                color:${BRAND_MUTED};
                font-size:11px;
                line-height:1.7;
              ">
                ${BRAND_TAGLINE}<br>
                ${escapeHtml(
                  footerMessage ||
                  "This is an automated notification from Bizzcheck."
                )}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
};

const buildAuditCompletionHtml = ({
  restaurantName,
  auditNumber,
  auditDate,
  auditorName,
  reportNumber,
  score,
  passedQuestions,
  failedQuestions,
  totalQuestions,
  reportAvailable,
}) => {
  const safeRestaurant = escapeHtml(
    restaurantName || "Restaurant Partner"
  );

  const reportMessage = reportAvailable
    ? "Your audit report is attached to this email as a PDF document for your records."
    : "Your audit submission has been received. The PDF report is not attached to this email yet.";

  const summary = `
    <div style="
      margin:24px 0;
      padding:20px;
      background:#F7FAF8;
      border:1px solid #E0E9E3;
      border-radius:8px;
    ">
      <h2 style="
        margin:0 0 16px;
        color:${BRAND_DARK};
        font-size:16px;
      ">
        Audit summary
      </h2>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        ${[
          ["Audit number", auditNumber],
          ["Report number", reportNumber],
          ["Audit date", auditDate],
          ["Auditor", auditorName],
          ["Overall score", score],
          ["Total questions", totalQuestions],
          ["Passed questions", passedQuestions],
          ["Failed questions", failedQuestions],
        ]
          .map(
            ([label, value]) => `
              <tr>
                <td style="
                  padding:9px 0;
                  color:${BRAND_MUTED};
                  font-size:13px;
                ">
                  ${escapeHtml(label)}
                </td>
                <td align="right" style="
                  padding:9px 0;
                  color:${BRAND_TEXT};
                  font-size:13px;
                  font-weight:600;
                ">
                  ${escapeHtml(value ?? "Not available")}
                </td>
              </tr>
            `
          )
          .join("")}
      </table>
    </div>
  `;

  return buildEmailLayout({
    heading: "Your restaurant audit update",
    badge: "AUDIT UPDATE",
    greeting: `
      <p style="
        margin:0 0 18px;
        font-size:15px;
        line-height:1.7;
      ">
        Hello ${safeRestaurant},
      </p>
    `,
    body: `
      <p style="
        margin:0 0 16px;
        font-size:14px;
        line-height:1.8;
      ">
        The Bizzcheck audit team has processed your audit submission.
        Please review the summary below and keep the report for your records.
      </p>

      <p style="
        margin:0 0 16px;
        font-size:14px;
        line-height:1.8;
      ">
        ${reportMessage}
      </p>

      <p style="
        margin:0 0 14px;
        font-size:13px;
        line-height:1.8;
      ">
        We recommend reviewing the audit findings and addressing
        any observations identified in the report.
      </p>
    `,
    summary,
    footerMessage: "This is an automated audit notification.",
  });
};

const buildCourseCertificateHtml = ({
  studentName,
  courseTitle,
  certificateNumber,
  verificationCode,
  completedAt,
}) => {
  const safeStudent = escapeHtml(studentName);
  const safeCourse = escapeHtml(courseTitle);
  const safeCertificateNumber = escapeHtml(certificateNumber);
  const safeVerificationCode = escapeHtml(verificationCode);

  const summary = `
    <div style="
      margin:24px 0;
      padding:20px;
      background:#F7FAF8;
      border:1px solid #E0E9E3;
      border-radius:8px;
    ">
      <h2 style="
        margin:0 0 16px;
        color:${BRAND_DARK};
        font-size:16px;
      ">
        Certificate details
      </h2>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding:9px 0;color:${BRAND_MUTED};font-size:13px;">
            Course
          </td>
          <td align="right" style="padding:9px 0;color:${BRAND_TEXT};font-size:13px;font-weight:600;">
            ${safeCourse}
          </td>
        </tr>

        <tr>
          <td style="padding:9px 0;color:${BRAND_MUTED};font-size:13px;">
            Certificate number
          </td>
          <td align="right" style="padding:9px 0;color:${BRAND_TEXT};font-size:13px;font-weight:600;">
            ${safeCertificateNumber}
          </td>
        </tr>

        <tr>
          <td style="padding:9px 0;color:${BRAND_MUTED};font-size:13px;">
            Verification code
          </td>
          <td align="right" style="padding:9px 0;color:${BRAND_TEXT};font-size:13px;font-weight:600;">
            ${safeVerificationCode}
          </td>
        </tr>

        <tr>
          <td style="padding:9px 0;color:${BRAND_MUTED};font-size:13px;">
            Completion date
          </td>
          <td align="right" style="padding:9px 0;color:${BRAND_TEXT};font-size:13px;font-weight:600;">
            ${escapeHtml(formatDate(completedAt))}
          </td>
        </tr>
      </table>
    </div>
  `;

  return buildEmailLayout({
    heading: "Congratulations on completing your course!",
    badge: "COURSE COMPLETED",
    greeting: `
      <p style="margin:0 0 18px;font-size:15px;line-height:1.7;">
        Hello ${safeStudent},
      </p>
    `,
    body: `
      <p style="margin:0 0 16px;font-size:14px;line-height:1.8;">
        Congratulations! You have successfully completed
        <strong>${safeCourse}</strong>.
      </p>

      <p style="margin:0 0 16px;font-size:14px;line-height:1.8;">
        Your personalized course completion certificate is attached
        to this email as a PDF.
      </p>

      <p style="margin:0;font-size:14px;line-height:1.8;">
        Thank you for learning with Bizzcheck. We wish you continued
        success in your professional journey.
      </p>
    `,
    summary,
    footerMessage: "Your course completion certificate is attached.",
  });
};

export const sendEmail = async ({
  to,
  subject,
  text,
  html,
  attachments = [],
  replyTo = EMAIL_REPLY_TO,
} = {}) => {
  const recipient = getEmailAddress(to);

  if (!recipient || !isValidEmail(recipient)) {
    throw new Error("A valid recipient email address is required.");
  }

  if (!subject) {
    throw new Error("An email subject is required.");
  }

  if (!Array.isArray(attachments)) {
    throw new Error("Email attachments must be an array.");
  }

  const mailer = getTransporter();

  const mailOptions = {
    from: EMAIL_FROM,
    to: recipient,
    subject,
    text: text || "",
    html: html || undefined,
    attachments,
  };

  if (replyTo && isValidEmail(replyTo)) {
    mailOptions.replyTo = replyTo;
  }

  try {
    const info = await mailer.sendMail(mailOptions);

    return {
      success: true,
      messageId: info.messageId,
      accepted: info.accepted || [],
      rejected: info.rejected || [],
      recipient,
      sentAt: new Date(),
    };
  } catch (error) {
    console.error(
      "[Bizzcheck Email] Delivery failed:",
      error.message
    );

    throw new Error(`Email delivery failed: ${error.message}`);
  }
};

export const sendAuditCompletionEmail = async ({
  to,
  restaurant,
  audit,
  report,
  pdfPath,
  pdfUrl,
} = {}) => {
  const recipient =
    getEmailAddress(to) ||
    getEmailAddress(restaurant?.email) ||
    getEmailAddress(restaurant?.contactEmail);

  if (!recipient || !isValidEmail(recipient)) {
    throw new Error(
      "Cannot send audit report: the restaurant has no valid registered email address."
    );
  }

  if (!audit) {
    throw new Error(
      "Cannot send audit report: audit data is required."
    );
  }

  const restaurantName =
    restaurant?.businessName ||
    restaurant?.restaurantName ||
    restaurant?.name ||
    "Restaurant Partner";

  const auditNumber =
    audit.auditNumber ||
    String(audit._id || audit.id || "Audit");

  const reportNumber =
    report?.reportNumber ||
    report?.reportId ||
    report?.reportNumberText ||
    "Not available";

  const auditDate =
    audit.submittedAt ||
    audit.completedAt ||
    audit.scheduledDate ||
    new Date();

  const auditorName =
    audit.auditorName ||
    audit.auditor?.fullName ||
    audit.auditor?.name ||
    "Bizzcheck Audit Team";

  const totalQuestions = Number(audit.totalQuestions || 0);
  const passedQuestions = Number(audit.passedQuestions || 0);
  const failedQuestions = Number(audit.failedQuestions || 0);

  const score =
    audit.percentage !== undefined &&
    audit.percentage !== null
      ? `${Number(audit.percentage)}%`
      : "Not calculated";

  const attachmentPath =
    pdfPath ||
    report?.filePath ||
    report?.pdf?.filePath ||
    null;

  const attachments = [];

  if (attachmentPath) {
    const resolvedPath = path.resolve(attachmentPath);

    try {
      await fs.access(resolvedPath);

      attachments.push({
        filename:
          report?.fileName ||
          report?.pdf?.fileName ||
          `${auditNumber}-audit-report.pdf`,
        path: resolvedPath,
        contentType: "application/pdf",
      });
    } catch {
      throw new Error(
        `The audit PDF was not found at: ${resolvedPath}`
      );
    }
  }

  const reportAvailable = attachments.length > 0;

  const html = buildAuditCompletionHtml({
    restaurantName,
    auditNumber,
    auditDate: formatDate(auditDate),
    auditorName,
    reportNumber,
    score,
    passedQuestions,
    failedQuestions,
    totalQuestions,
    reportAvailable,
  });

  const text = [
    `Hello ${restaurantName},`,
    "",
    "Your Bizzcheck audit submission has been processed.",
    "",
    `Audit number: ${auditNumber}`,
    `Report number: ${reportNumber}`,
    `Audit date: ${formatDate(auditDate)}`,
    `Auditor: ${auditorName}`,
    `Overall score: ${score}`,
    `Total questions: ${totalQuestions}`,
    `Passed: ${passedQuestions}`,
    `Failed: ${failedQuestions}`,
    "",
    reportAvailable
      ? "Your PDF audit report is attached."
      : "The PDF report is not attached to this email yet.",
    pdfUrl ? `Report link: ${pdfUrl}` : "",
    "",
    "Thank you for working with Bizzcheck.",
    BRAND_TAGLINE,
  ]
    .filter(Boolean)
    .join("\n");

  const result = await sendEmail({
    to: recipient,
    subject: `Bizzcheck Audit Report - ${auditNumber}`,
    text,
    html,
    attachments,
  });

  return {
    ...result,
    auditNumber,
    reportNumber,
    attachmentIncluded: reportAvailable,
    pdfUrl: pdfUrl || report?.fileUrl || "",
  };
};

export const sendCourseCertificateEmail = async ({
  to,
  student,
  studentName,
  studentEmail,
  course,
  courseTitle,
  certificate,
  certificateNumber,
  verificationCode,
  completedAt,
  pdfPath,
  filePath,
} = {}) => {
  const recipient =
    getEmailAddress(to) ||
    getEmailAddress(studentEmail) ||
    getEmailAddress(student?.email);

  if (!recipient || !isValidEmail(recipient)) {
    throw new Error(
      "A valid student email address is required to send the course certificate."
    );
  }

  const finalStudentName =
    asText(studentName) ||
    asText(student?.name) ||
    asText(student?.fullName) ||
    "Student";

  const finalCourseTitle =
    asText(courseTitle) ||
    asText(course?.title) ||
    asText(certificate?.courseTitle) ||
    "Course";

  const finalCertificateNumber =
    asText(certificateNumber) ||
    asText(certificate?.certificateNumber) ||
    asText(certificate?.certificateNo) ||
    "Not available";

  const finalVerificationCode =
    asText(verificationCode) ||
    asText(certificate?.verificationCode) ||
    "Not available";

  const finalCompletedAt =
    completedAt ||
    certificate?.completedAt ||
    certificate?.issuedAt ||
    new Date();

  const attachmentPath = pdfPath || filePath;

  if (!attachmentPath) {
    throw new Error(
      "The generated course certificate PDF path is required."
    );
  }

  const resolvedPath = path.resolve(attachmentPath);

  try {
    await fs.access(resolvedPath);
  } catch {
    throw new Error(
      "The course certificate PDF could not be found."
    );
  }

  const stat = await fs.stat(resolvedPath);

  if (!stat.isFile()) {
    throw new Error(
      "The course certificate attachment is not a valid file."
    );
  }

  const html = buildCourseCertificateHtml({
    studentName: finalStudentName,
    courseTitle: finalCourseTitle,
    certificateNumber: finalCertificateNumber,
    verificationCode: finalVerificationCode,
    completedAt: finalCompletedAt,
  });

  const text = [
    `Hello ${finalStudentName},`,
    "",
    `Congratulations on completing ${finalCourseTitle}.`,
    "",
    "Your personalized course completion certificate is attached as a PDF.",
    "",
    `Certificate number: ${finalCertificateNumber}`,
    `Verification code: ${finalVerificationCode}`,
    `Completion date: ${formatDate(finalCompletedAt)}`,
    "",
    "Thank you for learning with Bizzcheck.",
    BRAND_TAGLINE,
  ].join("\n");

  const result = await sendEmail({
    to: recipient,
    subject: `Your Bizzcheck Course Certificate - ${finalCourseTitle}`,
    text,
    html,
    attachments: [
      {
        filename: path.basename(resolvedPath),
        path: resolvedPath,
        contentType: "application/pdf",
      },
    ],
  });

  return {
    ...result,
    certificateNumber: finalCertificateNumber,
    courseTitle: finalCourseTitle,
    attachmentIncluded: true,
  };
};

export const verifyEmailConnection = async () => {
  const mailer = getTransporter();

  try {
    await mailer.verify();

    return {
      success: true,
      message: "SMTP connection verified successfully.",
    };
  } catch (error) {
    console.error(
      "[Bizzcheck Email] SMTP verification failed:",
      error.message
    );

    throw new Error(
      `SMTP verification failed: ${error.message}`
    );
  }
};

const emailService = {
  sendEmail,
  sendAuditCompletionEmail,
  sendCourseCertificateEmail,
  verifyEmailConnection,
};

export default emailService;





























// // ============================================================
// // BIZZCHECK - EMAIL SERVICE
// // File: backend/src/services/emailService.js
// //
// // Features:
// // - Audit completion email
// // - PDF report attachment
// // - Professional HTML email template
// // - SMTP configuration via environment variables
// // - Email validation and error handling
// //
// // Dependency:
// // npm install nodemailer
// // ============================================================

// import nodemailer from "nodemailer";
// import fs from "fs/promises";
// import path from "path";

// // ------------------------------------------------------------
// // SMTP CONFIGURATION
// // ------------------------------------------------------------

// const SMTP_HOST = process.env.SMTP_HOST || "";
// const SMTP_PORT = Number(process.env.SMTP_PORT || 587);

// const SMTP_SECURE =
//   String(process.env.SMTP_SECURE || "false")
//     .toLowerCase() === "true";

// const SMTP_USER = process.env.SMTP_USER || "";
// const SMTP_PASS = process.env.SMTP_PASS || "";

// const EMAIL_FROM =
//   process.env.EMAIL_FROM ||
//   SMTP_USER ||
//   "BizzCheck <noreply@bizcheck.in>";

// const EMAIL_REPLY_TO =
//   process.env.EMAIL_REPLY_TO || SMTP_USER || "";

// // ------------------------------------------------------------
// // BRAND CONFIGURATION
// // ------------------------------------------------------------

// const BRAND_NAME = "BizzCheck";
// const BRAND_TAGLINE = "Audit. Assure. Grow.";

// const BRAND_DARK = "#10383A";
// const BRAND_GREEN = "#29945F";
// const BRAND_LIGHT = "#EAF6EF";
// const BRAND_TEXT = "#263238";
// const BRAND_MUTED = "#687779";

// // ------------------------------------------------------------
// // BASIC HELPERS
// // ------------------------------------------------------------

// const asText = (value, fallback = "") => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return fallback;
//   }

//   if (typeof value === "object") {
//     return (
//       value.name ||
//       value.businessName ||
//       value.fullName ||
//       fallback
//     );
//   }

//   return String(value);
// };

// const escapeHtml = (value) =>
//   String(value ?? "")
//     .replace(/&/g, "&amp;")
//     .replace(/</g, "&lt;")
//     .replace(/>/g, "&gt;")
//     .replace(/"/g, "&quot;")
//     .replace(/'/g, "&#039;");

// const formatDate = (value) => {
//   if (!value) return "Not available";

//   const date = new Date(value);

//   if (Number.isNaN(date.getTime())) {
//     return "Not available";
//   }

//   return date.toLocaleString("en-IN", {
//     day: "2-digit",
//     month: "short",
//     year: "numeric",
//     hour: "2-digit",
//     minute: "2-digit",
//   });
// };

// const getEmailAddress = (value) => {
//   if (!value) return "";

//   if (typeof value === "string") {
//     return value.trim();
//   }

//   return String(
//     value.email ||
//     value.contactEmail ||
//     ""
//   ).trim();
// };

// const isValidEmail = (email) =>
//   /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
//     String(email || "").trim()
//   );

// // ------------------------------------------------------------
// // SMTP TRANSPORT
// // ------------------------------------------------------------

// let transporter = null;

// const getTransporter = () => {
//   if (transporter) {
//     return transporter;
//   }

//   if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
//     throw new Error(
//       "Email service is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in your backend .env file."
//     );
//   }

//   transporter = nodemailer.createTransport({
//     host: SMTP_HOST,
//     port: SMTP_PORT,
//     secure: SMTP_SECURE,
//     auth: {
//       user: SMTP_USER,
//       pass: SMTP_PASS,
//     },
//     connectionTimeout: 15000,
//     greetingTimeout: 15000,
//     socketTimeout: 20000,
//   });

//   return transporter;
// };
// // ------------------------------------------------------------
// // AUDIT COMPLETION EMAIL TEMPLATE
// // ------------------------------------------------------------

// const buildAuditCompletionHtml = ({
//   restaurantName,
//   auditNumber,
//   auditDate,
//   auditorName,
//   reportNumber,
//   score,
//   passedQuestions,
//   failedQuestions,
//   totalQuestions,
//   reportAvailable,
// }) => {
//   const safeRestaurant = escapeHtml(
//     restaurantName || "Restaurant Partner"
//   );

//   const safeAuditNumber = escapeHtml(
//     auditNumber || "Not available"
//   );

//   const safeAuditDate = escapeHtml(
//     auditDate || "Not available"
//   );

//   const safeAuditor = escapeHtml(
//     auditorName || "BizzCheck Audit Team"
//   );

//   const safeReportNumber = escapeHtml(
//     reportNumber || "Not available"
//   );

//   const safeScore = escapeHtml(
//     score ?? "Not calculated"
//   );

//   const safePassed = escapeHtml(
//     passedQuestions ?? 0
//   );

//   const safeFailed = escapeHtml(
//     failedQuestions ?? 0
//   );

//   const safeTotal = escapeHtml(
//     totalQuestions ?? 0
//   );

//   const reportMessage = reportAvailable
//     ? `
//       <p style="margin:0 0 16px;color:${BRAND_TEXT};line-height:1.7;">
//         Your audit report is attached to this email as a PDF
//         document for your records.
//       </p>
//     `
//     : `
//       <p style="margin:0 0 16px;color:${BRAND_TEXT};line-height:1.7;">
//         Your audit submission has been received. The PDF report
//         is not attached to this email yet.
//       </p>
//     `;

//   return `
// <!DOCTYPE html>
// <html lang="en">
// <head>
//   <meta charset="UTF-8">
//   <meta
//     name="viewport"
//     content="width=device-width, initial-scale=1.0"
//   >
//   <title>BizzCheck Audit Update</title>
// </head>

// <body style="
//   margin:0;
//   padding:0;
//   background:#F3F6F5;
//   font-family:Arial,Helvetica,sans-serif;
//   color:${BRAND_TEXT};
// ">

//   <table
//     role="presentation"
//     width="100%"
//     cellspacing="0"
//     cellpadding="0"
//     style="background:#F3F6F5;padding:28px 10px;"
//   >
//     <tr>
//       <td align="center">

//         <table
//           role="presentation"
//           width="600"
//           cellspacing="0"
//           cellpadding="0"
//           style="
//             width:100%;
//             max-width:600px;
//             background:#FFFFFF;
//             border-radius:12px;
//             overflow:hidden;
//           "
//         >

//           <!-- BRAND HEADER -->

//           <tr>
//             <td style="
//               background:${BRAND_DARK};
//               padding:30px 32px;
//               text-align:left;
//             ">

//               <div style="
//                 color:#FFFFFF;
//                 font-size:27px;
//                 font-weight:700;
//                 letter-spacing:1px;
//               ">
//                 BIZZCHECK
//               </div>

//               <div style="
//                 margin-top:7px;
//                 color:#BCE8D0;
//                 font-size:11px;
//                 letter-spacing:2px;
//               ">
//                 ${BRAND_TAGLINE}
//               </div>

//             </td>
//           </tr>

//           <!-- MAIN CONTENT -->

//           <tr>
//             <td style="padding:32px;">

//               <div style="
//                 display:inline-block;
//                 background:${BRAND_LIGHT};
//                 color:${BRAND_GREEN};
//                 padding:8px 12px;
//                 border-radius:5px;
//                 font-size:11px;
//                 font-weight:700;
//                 letter-spacing:0.5px;
//               ">
//                 AUDIT UPDATE
//               </div>

//               <h1 style="
//                 margin:20px 0 12px;
//                 color:${BRAND_DARK};
//                 font-size:25px;
//                 line-height:1.3;
//               ">
//                 Your restaurant audit update
//               </h1>

//               <p style="
//                 margin:0 0 18px;
//                 color:${BRAND_TEXT};
//                 font-size:15px;
//                 line-height:1.7;
//               ">
//                 Hello ${safeRestaurant},
//               </p>

//               <p style="
//                 margin:0 0 18px;
//                 color:${BRAND_TEXT};
//                 font-size:14px;
//                 line-height:1.8;
//               ">
//                 The BizzCheck audit team has processed your audit
//                 submission. Please review the summary below and
//                 keep the report for your records.
//               </p>

//               ${reportMessage}

//               <!-- AUDIT SUMMARY -->

//               <div style="
//                 margin:24px 0;
//                 padding:20px;
//                 background:#F7FAF8;
//                 border:1px solid #E0E9E3;
//                 border-radius:8px;
//               ">

//                 <h2 style="
//                   margin:0 0 18px;
//                   color:${BRAND_DARK};
//                   font-size:16px;
//                 ">
//                   Audit summary
//                 </h2>

//                 <table
//                   role="presentation"
//                   width="100%"
//                   cellspacing="0"
//                   cellpadding="0"
//                   style="font-size:13px;"
//                 >

//                   <tr>
//                     <td style="
//                       padding:9px 0;
//                       color:${BRAND_MUTED};
//                     ">
//                       Audit number
//                     </td>

//                     <td align="right" style="
//                       padding:9px 0;
//                       color:${BRAND_TEXT};
//                       font-weight:600;
//                     ">
//                       ${safeAuditNumber}
//                     </td>
//                   </tr>

//                   <tr>
//                     <td style="
//                       padding:9px 0;
//                       color:${BRAND_MUTED};
//                     ">
//                       Report number
//                     </td>

//                     <td align="right" style="
//                       padding:9px 0;
//                       color:${BRAND_TEXT};
//                       font-weight:600;
//                     ">
//                       ${safeReportNumber}
//                     </td>
//                   </tr>

//                   <tr>
//                     <td style="
//                       padding:9px 0;
//                       color:${BRAND_MUTED};
//                     ">
//                       Audit date
//                     </td>

//                     <td align="right" style="
//                       padding:9px 0;
//                       color:${BRAND_TEXT};
//                       font-weight:600;
//                     ">
//                       ${safeAuditDate}
//                     </td>
//                   </tr>

//                   <tr>
//                     <td style="
//                       padding:9px 0;
//                       color:${BRAND_MUTED};
//                     ">
//                       Auditor
//                     </td>

//                     <td align="right" style="
//                       padding:9px 0;
//                       color:${BRAND_TEXT};
//                       font-weight:600;
//                     ">
//                       ${safeAuditor}
//                     </td>
//                   </tr>

//                   <tr>
//                     <td style="
//                       padding:9px 0;
//                       color:${BRAND_MUTED};
//                     ">
//                       Overall score
//                     </td>

//                     <td align="right" style="
//                       padding:9px 0;
//                       color:${BRAND_GREEN};
//                       font-size:18px;
//                       font-weight:700;
//                     ">
//                       ${safeScore}
//                     </td>
//                   </tr>

//                 </table>

//                 <div style="
//                   margin-top:16px;
//                   padding-top:16px;
//                   border-top:1px solid #E0E9E3;
//                 ">

//                   <table
//                     role="presentation"
//                     width="100%"
//                     cellspacing="0"
//                     cellpadding="0"
//                   >
//                     <tr>

//                       <td width="33%" align="center">
//                         <div style="
//                           color:${BRAND_DARK};
//                           font-size:23px;
//                           font-weight:700;
//                         ">
//                           ${safeTotal}
//                         </div>
//                         <div style="
//                           margin-top:5px;
//                           color:${BRAND_MUTED};
//                           font-size:11px;
//                         ">
//                           Total
//                         </div>
//                       </td>

//                       <td width="33%" align="center">
//                         <div style="
//                           color:${BRAND_GREEN};
//                           font-size:23px;
//                           font-weight:700;
//                         ">
//                           ${safePassed}
//                         </div>
//                         <div style="
//                           margin-top:5px;
//                           color:${BRAND_MUTED};
//                           font-size:11px;
//                         ">
//                           Passed
//                         </div>
//                       </td>

//                       <td width="33%" align="center">
//                         <div style="
//                           color:#B83232;
//                           font-size:23px;
//                           font-weight:700;
//                         ">
//                           ${safeFailed}
//                         </div>
//                         <div style="
//                           margin-top:5px;
//                           color:${BRAND_MUTED};
//                           font-size:11px;
//                         ">
//                           Failed
//                         </div>
//                       </td>

//                     </tr>
//                   </table>

//                 </div>
//               </div>

//               <p style="
//                 margin:0 0 14px;
//                 color:${BRAND_TEXT};
//                 font-size:13px;
//                 line-height:1.8;
//               ">
//                 We recommend reviewing the audit findings and
//                 addressing any observations identified in the
//                 report.
//               </p>

//               <p style="
//                 margin:0;
//                 color:${BRAND_TEXT};
//                 font-size:13px;
//                 line-height:1.8;
//               ">
//                 Thank you for working with BizzCheck.
//               </p>

//             </td>
//           </tr>

//           <!-- FOOTER -->

//           <tr>
//             <td style="
//               background:#F7FAF8;
//               border-top:1px solid #E4ECE7;
//               padding:23px 32px;
//               text-align:center;
//             ">

//               <div style="
//                 color:${BRAND_DARK};
//                 font-size:13px;
//                 font-weight:700;
//               ">
//                 ${BRAND_NAME}
//               </div>

//               <div style="
//                 margin-top:7px;
//                 color:${BRAND_MUTED};
//                 font-size:11px;
//                 line-height:1.7;
//               ">
//                 ${BRAND_TAGLINE}<br>
//                 This is an automated audit notification.
//                 Please do not reply if this mailbox is unattended.
//               </div>

//             </td>
//           </tr>

//         </table>

//       </td>
//     </tr>
//   </table>

// </body>
// </html>
// `;
// };
// // ------------------------------------------------------------
// // GENERIC EMAIL SENDER
// // ------------------------------------------------------------

// export const sendEmail = async ({
//   to,
//   subject,
//   text,
//   html,
//   attachments = [],
//   replyTo = EMAIL_REPLY_TO,
// } = {}) => {
//   const recipient = getEmailAddress(to);

//   if (!recipient || !isValidEmail(recipient)) {
//     throw new Error(
//       "A valid recipient email address is required."
//     );
//   }

//   if (!subject) {
//     throw new Error(
//       "An email subject is required."
//     );
//   }

//   const mailer = getTransporter();

//   const mailOptions = {
//     from: EMAIL_FROM,
//     to: recipient,
//     subject,
//     text: text || "",
//     html: html || undefined,
//     attachments,
//   };

//   if (replyTo && isValidEmail(replyTo)) {
//     mailOptions.replyTo = replyTo;
//   }

//   try {
//     const info = await mailer.sendMail(mailOptions);

//     return {
//       success: true,
//       messageId: info.messageId,
//       accepted: info.accepted || [],
//       rejected: info.rejected || [],
//       recipient,
//     };
//   } catch (error) {
//     console.error(
//       "[BizzCheck Email] Delivery failed:",
//       error.message
//     );

//     throw new Error(
//       `Email delivery failed: ${error.message}`
//     );
//   }
// };

// // ------------------------------------------------------------
// // AUDIT COMPLETION EMAIL
// // ------------------------------------------------------------

// export const sendAuditCompletionEmail = async ({
//   to,
//   restaurant,
//   audit,
//   report,
//   pdfPath,
//   pdfUrl,
// } = {}) => {
//   const recipient =
//     getEmailAddress(to) ||
//     getEmailAddress(restaurant?.email) ||
//     getEmailAddress(restaurant?.contactEmail);

//   if (!recipient || !isValidEmail(recipient)) {
//     throw new Error(
//       "Cannot send audit report: the restaurant has no valid registered email address."
//     );
//   }

//   if (!audit) {
//     throw new Error(
//       "Cannot send audit report: audit data is required."
//     );
//   }

//   const restaurantName =
//     restaurant?.businessName ||
//     restaurant?.restaurantName ||
//     restaurant?.name ||
//     "Restaurant Partner";

//   const auditNumber =
//     audit.auditNumber ||
//     String(audit._id || audit.id || "Audit");

//   const reportNumber =
//     report?.reportNumber ||
//     report?.reportId ||
//     report?.reportNumberText ||
//     "Not available";

//   const auditDate =
//     audit.submittedAt ||
//     audit.completedAt ||
//     audit.scheduledDate ||
//     new Date();

//   const auditorName =
//     audit.auditorName ||
//     audit.auditor?.fullName ||
//     audit.auditor?.name ||
//     "BizzCheck Audit Team";

//   const totalQuestions = Number(
//     audit.totalQuestions || 0
//   );

//   const passedQuestions = Number(
//     audit.passedQuestions || 0
//   );

//   const failedQuestions = Number(
//     audit.failedQuestions || 0
//   );

//   const score =
//     audit.percentage !== undefined &&
//     audit.percentage !== null
//       ? `${Number(audit.percentage)}%`
//       : "Not calculated";

//   // Attach a locally generated PDF when one exists.
//   const attachmentPath =
//     pdfPath ||
//     report?.filePath ||
//     report?.pdf?.filePath ||
//     null;

//   const attachments = [];

//   if (attachmentPath) {
//     const resolvedPath = path.resolve(
//       attachmentPath
//     );

//     try {
//       await fs.access(resolvedPath);

//       attachments.push({
//         filename:
//           report?.fileName ||
//           report?.pdf?.fileName ||
//           `${auditNumber}-audit-report.pdf`,
//         path: resolvedPath,
//         contentType: "application/pdf",
//       });
//     } catch {
//       throw new Error(
//         `The audit PDF was not found at: ${resolvedPath}`
//       );
//     }
//   }

//   const reportAvailable = attachments.length > 0;

//   const html = buildAuditCompletionHtml({
//     restaurantName,
//     auditNumber,
//     auditDate: formatDate(auditDate),
//     auditorName,
//     reportNumber,
//     score,
//     passedQuestions,
//     failedQuestions,
//     totalQuestions,
//     reportAvailable,
//   });

//   const text = [
//     `Hello ${restaurantName},`,
//     "",
//     "Your BizzCheck audit submission has been processed.",
//     "",
//     `Audit number: ${auditNumber}`,
//     `Report number: ${reportNumber}`,
//     `Audit date: ${formatDate(auditDate)}`,
//     `Auditor: ${auditorName}`,
//     `Overall score: ${score}`,
//     `Total questions: ${totalQuestions}`,
//     `Passed: ${passedQuestions}`,
//     `Failed: ${failedQuestions}`,
//     "",
//     reportAvailable
//       ? "Your PDF audit report is attached."
//       : "The PDF report is not attached to this email yet.",
//     pdfUrl
//       ? `Report link: ${pdfUrl}`
//       : "",
//     "",
//     "Thank you for working with BizzCheck.",
//     BRAND_TAGLINE,
//   ]
//     .filter(Boolean)
//     .join("\n");

//   const result = await sendEmail({
//     to: recipient,
//     subject: `BizzCheck Audit Report - ${auditNumber}`,
//     text,
//     html,
//     attachments,
//   });

//   return {
//     ...result,
//     auditNumber,
//     reportNumber,
//     attachmentIncluded: reportAvailable,
//     pdfUrl: pdfUrl || report?.fileUrl || "",
//     sentAt: new Date(),
//   };
// };

// // ------------------------------------------------------------
// // SMTP CONNECTION VERIFICATION
// // ------------------------------------------------------------

// export const verifyEmailConnection = async () => {
//   const mailer = getTransporter();

//   try {
//     await mailer.verify();

//     return {
//       success: true,
//       message: "SMTP connection verified successfully.",
//     };
//   } catch (error) {
//     console.error(
//       "[BizzCheck Email] SMTP verification failed:",
//       error.message
//     );

//     throw new Error(
//       `SMTP verification failed: ${error.message}`
//     );
//   }
// };

// // ------------------------------------------------------------
// // DEFAULT EXPORT
// // ------------------------------------------------------------

// const emailService = {
//   sendEmail,
//   sendAuditCompletionEmail,
//   verifyEmailConnection,
// };

// export default emailService;