// ============================================================
// BIZZCHECK - EMAIL TEMPLATES
// File: backend/src/templates/emailTemplates.js
//
// Templates:
// 1. Audit completion email
// 2. Audit assignment notification
// 3. Audit status update
// 4. Welcome email
//
// These functions return email subject, HTML, and plain text.
// Sending emails is handled by emailService.js.
// ============================================================

const BRAND = {
  name: "BizzCheck",
  tagline: "Audit. Assure. Grow.",
  dark: "#10383A",
  green: "#29945F",
  lightGreen: "#EAF6EF",
  background: "#F4F7F6",
  text: "#263238",
  muted: "#687779",
  border: "#DCE5E1",
  red: "#B83232",
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const formatDate = (value) => {
  if (!value) return "Not available";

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

const layout = ({
  heading,
  eyebrow = "BIZZCHECK NOTIFICATION",
  content,
}) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  >
  <title>${escapeHtml(heading)}</title>
</head>

<body style="
  margin:0;
  padding:0;
  background:${BRAND.background};
  color:${BRAND.text};
  font-family:Arial,Helvetica,sans-serif;
">

  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    style="padding:24px 10px;background:${BRAND.background};"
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
            border-radius:10px;
            overflow:hidden;
          "
        >

          <tr>
            <td style="
              padding:28px 30px;
              background:${BRAND.dark};
            ">
              <div style="
                color:#FFFFFF;
                font-size:26px;
                font-weight:800;
                letter-spacing:1.5px;
              ">
                BIZZCHECK
              </div>

              <div style="
                margin-top:7px;
                color:#BCE8D0;
                font-size:10px;
                letter-spacing:2px;
                text-transform:uppercase;
              ">
                ${BRAND.tagline}
              </div>
            </td>
          </tr>

          <tr>
            <td style="padding:30px;">

              <div style="
                color:${BRAND.green};
                font-size:10px;
                font-weight:700;
                letter-spacing:1px;
              ">
                ${escapeHtml(eyebrow)}
              </div>

              <h1 style="
                margin:12px 0 18px;
                color:${BRAND.dark};
                font-size:24px;
                line-height:1.35;
              ">
                ${escapeHtml(heading)}
              </h1>

              ${content}

            </td>
          </tr>

          <tr>
            <td style="
              padding:22px 30px;
              background:#F7FAF8;
              border-top:1px solid ${BRAND.border};
              text-align:center;
            ">
              <div style="
                color:${BRAND.dark};
                font-size:13px;
                font-weight:700;
              ">
                ${BRAND.name}
              </div>

              <div style="
                margin-top:6px;
                color:${BRAND.muted};
                font-size:11px;
                line-height:1.7;
              ">
                ${BRAND.tagline}<br>
                This is an automated notification from BizzCheck.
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

const paragraph = (text) => `
  <p style="
    margin:0 0 16px;
    color:${BRAND.text};
    font-size:14px;
    line-height:1.8;
  ">
    ${text}
  </p>
`;

const detailTable = (items = []) => `
  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    style="
      margin:20px 0;
      border-collapse:collapse;
      font-size:13px;
    "
  >
    ${items.map(([label, value]) => `
      <tr>
        <td style="
          padding:10px 8px;
          border-bottom:1px solid ${BRAND.border};
          color:${BRAND.muted};
        ">
          ${escapeHtml(label)}
        </td>

        <td align="right" style="
          padding:10px 8px;
          border-bottom:1px solid ${BRAND.border};
          color:${BRAND.text};
          font-weight:600;
        ">
          ${escapeHtml(value)}
        </td>
      </tr>
    `).join("")}
  </table>
`;

// ------------------------------------------------------------
// 1. AUDIT COMPLETION EMAIL
// ------------------------------------------------------------

export const auditCompletionEmail = ({
  restaurantName = "Restaurant Partner",
  auditNumber = "Not available",
  reportNumber = "Not available",
  auditDate = new Date(),
  auditorName = "BizzCheck Audit Team",
  score = "Not calculated",
  passedQuestions = 0,
  failedQuestions = 0,
  totalQuestions = 0,
  reportAvailable = false,
} = {}) => {
  const content = `
    ${paragraph(
      `Hello ${escapeHtml(restaurantName)},`
    )}

    ${paragraph(
      "Your BizzCheck restaurant audit submission has been processed. Please review the details below and retain your report for your records."
    )}

    ${detailTable([
      ["Audit number", auditNumber],
      ["Report number", reportNumber],
      ["Audit date", formatDate(auditDate)],
      ["Auditor", auditorName],
      ["Overall score", score],
      ["Total questions", totalQuestions],
      ["Passed questions", passedQuestions],
      ["Failed questions", failedQuestions],
    ])}

    ${paragraph(
      reportAvailable
        ? "Your PDF audit report is attached to this email."
        : "Your audit submission has been received. The PDF report is not attached to this email."
    )}

    ${paragraph(
      "Please review any findings and take appropriate action where necessary. Thank you for working with BizzCheck."
    )}
  `;

  const text = [
    `Hello ${restaurantName},`,
    "",
    "Your BizzCheck restaurant audit submission has been processed.",
    "",
    `Audit number: ${auditNumber}`,
    `Report number: ${reportNumber}`,
    `Audit date: ${formatDate(auditDate)}`,
    `Auditor: ${auditorName}`,
    `Overall score: ${score}`,
    `Total questions: ${totalQuestions}`,
    `Passed questions: ${passedQuestions}`,
    `Failed questions: ${failedQuestions}`,
    "",
    reportAvailable
      ? "Your PDF audit report is attached."
      : "The PDF report is not attached to this email.",
    "",
    "Thank you for working with BizzCheck.",
    BRAND.tagline,
  ].join("\n");

  return {
    subject: `BizzCheck Audit Report - ${auditNumber}`,
    html: layout({
      heading: "Your restaurant audit update",
      eyebrow: "AUDIT COMPLETED",
      content,
    }),
    text,
  };
};

// ------------------------------------------------------------
// 2. AUDIT ASSIGNMENT EMAIL
// ------------------------------------------------------------

export const auditAssignmentEmail = ({
  auditorName = "Auditor",
  restaurantName = "Restaurant",
  auditNumber = "Not available",
  auditType = "Restaurant Audit",
  scheduledDate = null,
  dueDate = null,
  assignedBy = "BizzCheck Admin",
  dashboardUrl = "",
} = {}) => {
  const content = `
    ${paragraph(
      `Hello ${escapeHtml(auditorName)},`
    )}

    ${paragraph(
      "A new restaurant audit has been assigned to you. Please review the details below and follow the assignment instructions in your auditor dashboard."
    )}

    ${detailTable([
      ["Restaurant", restaurantName],
      ["Audit number", auditNumber],
      ["Audit type", auditType],
      ["Scheduled date", formatDate(scheduledDate)],
      ["Due date", formatDate(dueDate)],
      ["Assigned by", assignedBy],
    ])}

    ${
      dashboardUrl
        ? `
          <p style="margin:22px 0;">
            <a
              href="${escapeHtml(dashboardUrl)}"
              style="
                display:inline-block;
                padding:12px 20px;
                background:${BRAND.green};
                color:#FFFFFF;
                text-decoration:none;
                font-weight:700;
                border-radius:5px;
              "
            >
              Open Auditor Dashboard
            </a>
          </p>
        `
        : ""
    }

    ${paragraph(
      "Please check the assignment details and contact your administrator if you notice any discrepancies."
    )}
  `;

  const text = [
    `Hello ${auditorName},`,
    "",
    "A new restaurant audit has been assigned to you.",
    "",
    `Restaurant: ${restaurantName}`,
    `Audit number: ${auditNumber}`,
    `Audit type: ${auditType}`,
    `Scheduled date: ${formatDate(scheduledDate)}`,
    `Due date: ${formatDate(dueDate)}`,
    `Assigned by: ${assignedBy}`,
    dashboardUrl ? `Dashboard: ${dashboardUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: `New Audit Assignment - ${auditNumber}`,
    html: layout({
      heading: "A new audit has been assigned",
      eyebrow: "AUDIT ASSIGNMENT",
      content,
    }),
    text,
  };
};

// ------------------------------------------------------------
// 3. AUDIT STATUS UPDATE EMAIL
// ------------------------------------------------------------

export const auditStatusUpdateEmail = ({
  recipientName = "Restaurant Partner",
  restaurantName = "Restaurant",
  auditNumber = "Not available",
  previousStatus = "",
  currentStatus = "Updated",
  message = "",
  updatedAt = new Date(),
  dashboardUrl = "",
} = {}) => {
  const statusMessage = message
    ? paragraph(escapeHtml(message))
    : "";

  const content = `
    ${paragraph(
      `Hello ${escapeHtml(recipientName)},`
    )}

    ${paragraph(
      `There has been an update to the BizzCheck audit for ${escapeHtml(restaurantName)}.`
    )}

    ${detailTable([
      ["Audit number", auditNumber],
      ["Previous status", previousStatus || "Not specified"],
      ["Current status", currentStatus],
      ["Updated at", formatDate(updatedAt)],
    ])}

    ${statusMessage}

    ${
      dashboardUrl
        ? `
          <p style="margin:22px 0;">
            <a
              href="${escapeHtml(dashboardUrl)}"
              style="
                display:inline-block;
                padding:12px 20px;
                background:${BRAND.green};
                color:#FFFFFF;
                text-decoration:none;
                font-weight:700;
                border-radius:5px;
              "
            >
              View Audit
            </a>
          </p>
        `
        : ""
    }

    ${paragraph(
      "Please contact the BizzCheck team if you require clarification about this update."
    )}
  `;

  const text = [
    `Hello ${recipientName},`,
    "",
    `Audit update for ${restaurantName}`,
    "",
    `Audit number: ${auditNumber}`,
    `Previous status: ${previousStatus || "Not specified"}`,
    `Current status: ${currentStatus}`,
    `Updated at: ${formatDate(updatedAt)}`,
    message,
    dashboardUrl ? `View audit: ${dashboardUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: `Audit Status Update - ${auditNumber}`,
    html: layout({
      heading: "Your audit status has changed",
      eyebrow: "AUDIT STATUS UPDATE",
      content,
    }),
    text,
  };
};

// ------------------------------------------------------------
// 4. WELCOME EMAIL
// ------------------------------------------------------------

export const welcomeEmail = ({
  name = "there",
  role = "User",
  loginUrl = "",
  supportEmail = "",
} = {}) => {
  const content = `
    ${paragraph(
      `Hello ${escapeHtml(name)},`
    )}

    ${paragraph(
      "Welcome to BizzCheck! Your account has been created successfully."
    )}

    ${detailTable([
      ["Account name", name],
      ["Account role", role],
    ])}

    ${paragraph(
      "You can sign in to access the features available for your account."
    )}

    ${
      loginUrl
        ? `
          <p style="margin:22px 0;">
            <a
              href="${escapeHtml(loginUrl)}"
              style="
                display:inline-block;
                padding:12px 20px;
                background:${BRAND.green};
                color:#FFFFFF;
                text-decoration:none;
                font-weight:700;
                border-radius:5px;
              "
            >
              Sign In to BizzCheck
            </a>
          </p>
        `
        : ""
    }

    ${
      supportEmail
        ? paragraph(
            `For assistance, contact ${escapeHtml(supportEmail)}.`
          )
        : ""
    }

    ${paragraph(
      "We're glad to have you with us."
    )}
  `;

  const text = [
    `Hello ${name},`,
    "",
    "Welcome to BizzCheck! Your account has been created successfully.",
    `Account role: ${role}`,
    loginUrl ? `Sign in: ${loginUrl}` : "",
    supportEmail ? `Support: ${supportEmail}` : "",
    "",
    BRAND.tagline,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: "Welcome to BizzCheck",
    html: layout({
      heading: "Welcome to BizzCheck",
      eyebrow: "ACCOUNT CREATED",
      content,
    }),
    text,
  };
};


/* ============================================================
   PART 3: AUDIT REMINDER, REVIEW EMAILS & EXPORTS
   File: backend/src/templates/emailTemplates.js
   ============================================================ */

/**
 * Audit reminder email.
 */
export const auditReminderEmail = ({
  recipientName = "Auditor",
  auditNumber = "",
  restaurantName = "Restaurant",
  dueDate = null,
  auditUrl = "",
  message = "",
} = {}) => {
  const subject = `Reminder: Audit ${auditNumber || "assigned audit"} requires attention`;

  const dueDateText = dueDate ? formatDate(dueDate) : "Not specified";

  const content = `
    ${paragraph(`Hello ${escapeHtml(recipientName)},`)}
    ${paragraph(
      `This is a reminder about your assigned audit for <strong>${escapeHtml(
        restaurantName
      )}</strong>.`
    )}
    ${detailTable([
      ["Audit Number", auditNumber || "Not assigned"],
      ["Restaurant", restaurantName],
      ["Due Date", dueDateText],
      ["Status", "Action required"],
    ])}
    ${message ? paragraph(escapeHtml(message)) : ""}
    ${
      auditUrl
        ? `<p style="margin:24px 0;">
            <a href="${escapeHtml(auditUrl)}"
              style="display:inline-block;background:#0f766e;color:#ffffff;
              padding:12px 20px;border-radius:7px;text-decoration:none;
              font-weight:600;">
              Open Audit
            </a>
          </p>`
        : ""
    }
    ${paragraph("Please review the audit and complete the required actions before the due date.")}
  `;

  return {
    subject,
    html: layout({
      title: "Audit Reminder",
      preheader: `Reminder for audit ${auditNumber || ""}`,
      content,
    }),
    text: [
      `Hello ${recipientName},`,
      "",
      `This is a reminder about your audit for ${restaurantName}.`,
      `Audit Number: ${auditNumber || "Not assigned"}`,
      `Due Date: ${dueDateText}`,
      "Status: Action required",
      message,
      auditUrl ? `Open Audit: ${auditUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
};

/**
 * Audit review result email.
 * Use when an administrator approves or rejects an audit.
 */
export const auditReviewEmail = ({
  recipientName = "Auditor",
  auditNumber = "",
  restaurantName = "Restaurant",
  reviewStatus = "reviewed",
  reviewerName = "Audit Review Team",
  reviewComments = "",
  auditUrl = "",
} = {}) => {
  const normalizedStatus = String(reviewStatus).toLowerCase();
  const isApproved = normalizedStatus === "approved";
  const isRejected = normalizedStatus === "rejected";

  const statusLabel = isApproved
    ? "Approved"
    : isRejected
      ? "Rejected"
      : "Reviewed";

  const subject = `Audit ${auditNumber || ""}: ${statusLabel}`;

  const statusColor = isApproved
    ? "#15803d"
    : isRejected
      ? "#b91c1c"
      : "#0f766e";

  const statusMessage = isApproved
    ? "Your audit has been approved by the review team."
    : isRejected
      ? "Your audit has been returned for corrections. Please review the comments and make the required updates."
      : "Your audit has been reviewed by the review team.";

  const content = `
    ${paragraph(`Hello ${escapeHtml(recipientName)},`)}
    ${paragraph(statusMessage)}
    ${detailTable([
      ["Audit Number", auditNumber || "Not assigned"],
      ["Restaurant", restaurantName],
      ["Review Status", statusLabel],
      ["Reviewed By", reviewerName],
    ])}
    ${
      reviewComments
        ? `<div style="margin:20px 0;padding:16px;border-left:4px solid ${statusColor};
            background:#f8fafc;border-radius:4px;">
            <strong style="color:${statusColor};">Review Comments</strong>
            <p style="margin:8px 0 0;white-space:pre-wrap;">${escapeHtml(
              reviewComments
            )}</p>
          </div>`
        : ""
    }
    ${
      auditUrl
        ? `<p style="margin:24px 0;">
            <a href="${escapeHtml(auditUrl)}"
              style="display:inline-block;background:#0f766e;color:#ffffff;
              padding:12px 20px;border-radius:7px;text-decoration:none;
              font-weight:600;">
              View Audit
            </a>
          </p>`
        : ""
    }
  `;

  return {
    subject,
    html: layout({
      title: `Audit ${statusLabel}`,
      preheader: `Audit ${auditNumber || ""} has been ${statusLabel.toLowerCase()}`,
      content,
    }),
    text: [
      `Hello ${recipientName},`,
      "",
      statusMessage,
      `Audit Number: ${auditNumber || "Not assigned"}`,
      `Restaurant: ${restaurantName}`,
      `Review Status: ${statusLabel}`,
      `Reviewed By: ${reviewerName}`,
      reviewComments ? `Review Comments: ${reviewComments}` : "",
      auditUrl ? `View Audit: ${auditUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
};

/**
 * General notification email.
 */
export const notificationEmail = ({
  recipientName = "there",
  subject = "BizzCheck Notification",
  title = "Notification",
  message = "",
  actionUrl = "",
  actionLabel = "View Details",
} = {}) => {
  const content = `
    ${paragraph(`Hello ${escapeHtml(recipientName)},`)}
    ${paragraph(escapeHtml(message))}
    ${
      actionUrl
        ? `<p style="margin:24px 0;">
            <a href="${escapeHtml(actionUrl)}"
              style="display:inline-block;background:#0f766e;color:#ffffff;
              padding:12px 20px;border-radius:7px;text-decoration:none;
              font-weight:600;">
              ${escapeHtml(actionLabel)}
            </a>
          </p>`
        : ""
    }
  `;

  return {
    subject,
    html: layout({
      title,
      preheader: subject,
      content,
    }),
    text: [
      `Hello ${recipientName},`,
      "",
      message,
      actionUrl ? `${actionLabel}: ${actionUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
};

/* ============================================================
   DEFAULT EXPORT
   ============================================================ */

export default {
  auditCompletionEmail,
  auditAssignmentEmail,
  auditStatusUpdateEmail,
  welcomeEmail,
  auditReminderEmail,
  auditReviewEmail,
  notificationEmail,
};
