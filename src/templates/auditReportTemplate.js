// ============================================================
// BIZZCHECK - AUDIT REPORT TEMPLATE
// File: backend/src/templates/auditReportTemplate.js
//
// Purpose:
// - Prepare consistent audit report data
// - Format audit details, scores, and findings
// - Provide an HTML report template for email or web preview
// - Keep report data separate from PDF generation
//
// Compatible with:
// backend/src/services/pdfService.js
// backend/src/services/emailService.js
// ============================================================

const BRAND = {
  name: "BIZZCHECK",
  tagline: "Audit. Assure. Grow.",
  dark: "#10383A",
  green: "#29945F",
  lightGreen: "#EAF6EF",
  background: "#F4F7F6",
  text: "#263238",
  muted: "#687779",
  border: "#DCE5E1",
  red: "#B83232",
  paleRed: "#FCEEEE",
  amber: "#A96D13",
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const asText = (value, fallback = "Not available") => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.businessName ||
      value.fullName ||
      value.label ||
      fallback
    );
  }

  return String(value);
};

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : fallback;
};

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

const normalizeResult = (response) => {
  const result = String(
    response?.result ||
    response?.status ||
    ""
  ).toLowerCase();

  if (
    ["pass", "passed", "approved"].includes(result)
  ) {
    return "PASS";
  }

  if (
    [
      "fail",
      "failed",
      "rejected",
      "needs_review",
    ].includes(result)
  ) {
    return "FAIL";
  }

  if (
    ["not_applicable", "n/a", "na"].includes(result)
  ) {
    return "N/A";
  }

  if (
    ["pending", "unanswered"].includes(result)
  ) {
    return "PENDING";
  }

  return result
    ? result.toUpperCase().replaceAll("_", " ")
    : "REVIEW";
};

const normalizeAnswer = (response) => {
  const answer =
    response?.normalizedAnswer ??
    response?.answer;

  if (
    answer === undefined ||
    answer === null ||
    answer === ""
  ) {
    return "Not answered";
  }

  if (typeof answer === "boolean") {
    return answer ? "Yes" : "No";
  }

  if (Array.isArray(answer)) {
    return answer
      .map((item) => asText(item))
      .join(", ");
  }

  if (typeof answer === "object") {
    if (answer.label) return String(answer.label);

    if (answer.value !== undefined) {
      return String(answer.value);
    }

    return JSON.stringify(answer);
  }

  return String(answer);
};

// ------------------------------------------------------------
// PREPARE REPORT DATA
// ------------------------------------------------------------

export const prepareAuditReportData = ({
  audit = {},
  restaurant = {},
  responses = [],
  findings = [],
  correctiveActions = [],
  reportNumber = "",
} = {}) => {
  const safeResponses = Array.isArray(responses)
    ? responses
    : [];

  const safeFindings = Array.isArray(findings)
    ? findings
    : [];

  const safeActions = Array.isArray(correctiveActions)
    ? correctiveActions
    : [];

  const normalizedResponses = safeResponses.map(
    (response, index) => ({
      number: index + 1,

      question:
        response?.questionText ||
        response?.question?.question ||
        response?.snapshot?.question ||
        "Audit question",

      category:
        response?.categoryName ||
        response?.category?.name ||
        response?.snapshot?.category ||
        "General",

      answer: normalizeAnswer(response),

      result: normalizeResult(response),

      score: toNumber(response?.score),

      maxScore: toNumber(response?.maxScore),

      comment:
        response?.comment ||
        response?.notes ||
        "",

      evidenceCount: toNumber(
        response?.evidenceCount,
        Array.isArray(response?.evidence)
          ? response.evidence.length
          : 0
      ),
    })
  );

  const passed = normalizedResponses.filter(
    (item) => item.result === "PASS"
  ).length;

  const failed = normalizedResponses.filter(
    (item) => item.result === "FAIL"
  ).length;

  const notApplicable = normalizedResponses.filter(
    (item) => item.result === "N/A"
  ).length;

  const pending = normalizedResponses.filter(
    (item) =>
      item.result === "PENDING" ||
      item.answer === "Not answered"
  ).length;

  const totalScore = normalizedResponses.reduce(
    (sum, item) => sum + item.score,
    0
  );

  const maximumScore = normalizedResponses.reduce(
    (sum, item) => sum + item.maxScore,
    0
  );

  const calculatedPercentage =
    maximumScore > 0
      ? Math.round(
          (totalScore / maximumScore) * 100
        )
      : 0;

  const percentage = toNumber(
    audit.percentage,
    calculatedPercentage
  );

  return {
    branding: BRAND,

    reportNumber:
      reportNumber ||
      audit.reportNumber ||
      `RPT-${Date.now()}`,

    generatedAt: new Date(),

    audit: {
      id: String(audit._id || audit.id || ""),
      number:
        audit.auditNumber ||
        String(audit._id || audit.id || "Audit"),

      type:
        audit.auditType ||
        audit.type ||
        "Restaurant Audit",

      status: asText(audit.status),

      scheduledDate: formatDate(
        audit.scheduledDate
      ),

      startedAt: formatDate(
        audit.startedAt
      ),

      submittedAt: formatDate(
        audit.submittedAt ||
        audit.completedAt
      ),

      auditor:
        audit.auditorName ||
        audit.auditor?.fullName ||
        audit.auditor?.name ||
        "Assigned auditor",
    },

    restaurant: {
      name:
        restaurant.businessName ||
        restaurant.restaurantName ||
        restaurant.name ||
        audit.restaurantName ||
        "Restaurant",

      address:
        restaurant.address?.fullAddress ||
        restaurant.fullAddress ||
        (
          typeof restaurant.address === "string"
            ? restaurant.address
            : ""
        ) ||
        audit.restaurantAddress ||
        "Not available",

      email:
        restaurant.email ||
        audit.restaurantEmail ||
        "Not available",

      phone:
        restaurant.phone ||
        audit.restaurantPhone ||
        "Not available",
    },

    summary: {
      totalQuestions:
        toNumber(audit.totalQuestions, normalizedResponses.length),

      passedQuestions:
        toNumber(audit.passedQuestions, passed),

      failedQuestions:
        toNumber(audit.failedQuestions, failed),

      notApplicableQuestions:
        toNumber(
          audit.notApplicableQuestions,
          notApplicable
        ),

      pendingQuestions: pending,

      totalScore,

      maximumScore,

      percentage,

      result:
        audit.result ||
        (failed > 0 ? "needs_review" : "passed"),
    },

    responses: normalizedResponses,

    findings: safeFindings,

    correctiveActions: safeActions,
  };
};

// ------------------------------------------------------------
// HTML HELPERS
// ------------------------------------------------------------

const renderInfoRow = (label, value) => `
  <tr>
    <td class="info-label">${escapeHtml(label)}</td>
    <td class="info-value">${escapeHtml(value)}</td>
  </tr>
`;

const renderStatCard = (label, value, variant = "") => `
  <div class="stat-card ${escapeHtml(variant)}">
    <div class="stat-value">${escapeHtml(value)}</div>
    <div class="stat-label">${escapeHtml(label)}</div>
  </div>
`;

const renderResponseRow = (response) => {
  const result = response.result || "REVIEW";

  const resultClass =
    result === "PASS"
      ? "pass"
      : result === "FAIL"
        ? "fail"
        : result === "N/A"
          ? "na"
          : "pending";

  return `
    <tr>
      <td class="question-number">
        ${escapeHtml(response.number)}
      </td>

      <td>
        <div class="question-category">
          ${escapeHtml(response.category)}
        </div>

        <div class="question-text">
          ${escapeHtml(response.question)}
        </div>

        <div class="answer-text">
          <strong>Answer:</strong>
          ${escapeHtml(response.answer)}
        </div>

        ${
          response.comment
            ? `
              <div class="comment-text">
                <strong>Auditor comment:</strong>
                ${escapeHtml(response.comment)}
              </div>
            `
            : ""
        }

        ${
          response.evidenceCount > 0
            ? `
              <div class="evidence-text">
                Evidence files: ${escapeHtml(
                  response.evidenceCount
                )}
              </div>
            `
            : ""
        }
      </td>

      <td>
        <span class="result-badge ${resultClass}">
          ${escapeHtml(result)}
        </span>
      </td>

      <td class="score-cell">
        ${escapeHtml(response.score)}
        /
        ${escapeHtml(response.maxScore)}
      </td>
    </tr>
  `;
};

// ------------------------------------------------------------
// FINDINGS HTML
// ------------------------------------------------------------

const renderFindings = (findings = []) => {
  if (!findings.length) {
    return `
      <div class="empty-state">
        No separate findings were supplied for this report.
      </div>
    `;
  }

  return findings
    .map((finding, index) => {
      const title =
        finding.title ||
        finding.questionText ||
        finding.question ||
        `Finding ${index + 1}`;

      const description =
        finding.description ||
        finding.comment ||
        finding.recommendation ||
        "No additional description provided.";

      const severity = String(
        finding.severity || "Medium"
      ).toUpperCase();

      return `
        <div class="finding-card">
          <div class="finding-heading">
            <span>
              Finding ${escapeHtml(
                finding.findingNumber || index + 1
              )}
            </span>

            <span class="severity">
              ${escapeHtml(severity)}
            </span>
          </div>

          <h3>${escapeHtml(title)}</h3>

          <p>
            ${escapeHtml(description)}
          </p>

          ${
            finding.recommendation
              ? `
                <div class="recommendation">
                  <strong>Recommendation:</strong>
                  ${escapeHtml(finding.recommendation)}
                </div>
              `
              : ""
          }
        </div>
      `;
    })
    .join("");
};

// ------------------------------------------------------------
// CORRECTIVE ACTION HTML
// ------------------------------------------------------------

const renderCorrectiveActions = (actions = []) => {
  if (!actions.length) {
    return `
      <div class="empty-state">
        No corrective actions were supplied for this report.
      </div>
    `;
  }

  return `
    <table class="data-table">
      <thead>
        <tr>
          <th>Action</th>
          <th>Status</th>
          <th>Due date</th>
        </tr>
      </thead>

      <tbody>
        ${actions
          .map(
            (action) => `
              <tr>
                <td>
                  ${escapeHtml(
                    action.title ||
                    action.description ||
                    "Corrective action"
                  )}
                </td>

                <td>
                  ${escapeHtml(
                    action.status || "Open"
                  )}
                </td>

                <td>
                  ${escapeHtml(
                    formatDate(action.dueDate)
                  )}
                </td>
              </tr>
            `
          )
          .join("")}
      </tbody>
    </table>
  `;
};

// ------------------------------------------------------------
// COMPLETE HTML REPORT
// ------------------------------------------------------------

export const buildAuditReportHtml = (input = {}) => {
  const data =
    input.summary && input.responses
      ? input
      : prepareAuditReportData(input);

  const { audit, restaurant, summary } = data;

  const failed = Number(summary.failedQuestions || 0);

  const outcomeLabel = String(
    summary.result || "review"
  )
    .replaceAll("_", " ")
    .toUpperCase();

  const outcomeClass =
    failed > 0 ? "outcome-fail" : "outcome-pass";

  const responsesHtml = data.responses.length
    ? data.responses.map(renderResponseRow).join("")
    : `
      <tr>
        <td colspan="4" class="empty-state">
          No audit responses were provided.
        </td>
      </tr>
    `;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<title>
  BizzCheck Audit Report - ${escapeHtml(data.reportNumber)}
</title>

<style>
  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    background: #F4F7F6;
    color: ${BRAND.text};
    font-family: Arial, Helvetica, sans-serif;
    font-size: 13px;
    line-height: 1.6;
  }

  .report {
    width: 100%;
    max-width: 1000px;
    margin: 24px auto;
    padding: 28px;
    background: #FFFFFF;
  }

  .report-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 26px;
    background: ${BRAND.dark};
    color: #FFFFFF;
  }

  .brand-name {
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 2px;
  }

  .brand-tagline {
    margin-top: 4px;
    color: #BCE8D0;
    font-size: 10px;
    letter-spacing: 2px;
    text-transform: uppercase;
  }

  .report-label {
    font-size: 10px;
    color: #D7EAE0;
    text-align: right;
  }

  .report-number {
    margin-top: 4px;
    font-size: 12px;
    font-weight: 700;
    text-align: right;
  }

  .intro {
    padding: 24px 0 18px;
    border-bottom: 1px solid ${BRAND.border};
  }

  .intro h1 {
    margin: 0 0 8px;
    color: ${BRAND.dark};
    font-size: 25px;
  }

  .intro p {
    margin: 0;
    color: ${BRAND.muted};
  }

  .section {
    margin-top: 25px;
    page-break-inside: auto;
  }

  .section-title {
    margin: 0 0 14px;
    padding: 10px 12px;
    background: ${BRAND.lightGreen};
    border-left: 4px solid ${BRAND.green};
    color: ${BRAND.dark};
    font-size: 15px;
    page-break-after: avoid;
  }

  .restaurant-name {
    margin: 0 0 10px;
    color: ${BRAND.dark};
    font-size: 21px;
  }

  .info-table {
    width: 100%;
    border-collapse: collapse;
  }

  .info-table td {
    padding: 9px 10px;
    border-bottom: 1px solid ${BRAND.border};
    vertical-align: top;
    overflow-wrap: anywhere;
  }

  .info-label {
    width: 35%;
    color: ${BRAND.muted};
  }

  .info-value {
    font-weight: 600;
  }

  .outcome {
    display: inline-block;
    margin-top: 12px;
    padding: 7px 12px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 800;
  }

  .outcome-pass {
    background: ${BRAND.lightGreen};
    color: ${BRAND.green};
  }

  .outcome-fail {
    background: ${BRAND.paleRed};
    color: ${BRAND.red};
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }

  .stat-card {
    min-width: 0;
    padding: 17px 12px;
    background: #F7FAF8;
    border: 1px solid ${BRAND.border};
    border-radius: 6px;
  }

  .stat-value {
    color: ${BRAND.dark};
    font-size: 25px;
    font-weight: 800;
    overflow-wrap: anywhere;
  }

  .stat-label {
    margin-top: 4px;
    color: ${BRAND.muted};
    font-size: 11px;
  }

  .stat-card.fail .stat-value {
    color: ${BRAND.red};
  }

  .score-panel {
    display: flex;
    align-items: center;
    gap: 22px;
    margin-top: 14px;
    padding: 20px;
    background: ${BRAND.lightGreen};
    border-radius: 6px;
  }

  .score-number {
    color: ${BRAND.green};
    font-size: 35px;
    font-weight: 800;
  }

  .score-description {
    color: ${BRAND.dark};
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
  }

  .data-table th {
    padding: 11px 9px;
    background: ${BRAND.dark};
    color: #FFFFFF;
    text-align: left;
    font-size: 11px;
  }

  .data-table td {
    padding: 11px 9px;
    border-bottom: 1px solid ${BRAND.border};
    vertical-align: top;
    overflow-wrap: anywhere;
  }

  .data-table tr {
    page-break-inside: avoid;
  }

  .question-number {
    width: 35px;
    color: ${BRAND.muted};
  }

  .question-category {
    margin-bottom: 4px;
    color: ${BRAND.green};
    font-size: 10px;
    font-weight: 700;
  }

  .question-text {
    color: ${BRAND.dark};
    font-weight: 700;
  }

  .answer-text,
  .comment-text,
  .evidence-text {
    margin-top: 6px;
    font-size: 11px;
    overflow-wrap: anywhere;
  }

  .comment-text {
    color: ${BRAND.muted};
  }

  .result-badge {
    display: inline-block;
    padding: 4px 7px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 800;
  }

  .result-badge.pass {
    background: ${BRAND.lightGreen};
    color: ${BRAND.green};
  }

  .result-badge.fail {
    background: ${BRAND.paleRed};
    color: ${BRAND.red};
  }

  .result-badge.na,
  .result-badge.pending {
    background: #EEF1F1;
    color: ${BRAND.muted};
  }

  .score-cell {
    white-space: nowrap;
  }

  .finding-card {
    margin-bottom: 12px;
    padding: 15px;
    border: 1px solid ${BRAND.border};
    border-left: 4px solid ${BRAND.red};
    border-radius: 4px;
    page-break-inside: avoid;
  }

  .finding-heading {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    color: ${BRAND.red};
    font-size: 10px;
    font-weight: 800;
  }

  .finding-card h3 {
    margin: 8px 0;
    color: ${BRAND.dark};
    font-size: 14px;
  }

  .finding-card p {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .recommendation {
    margin-top: 10px;
    padding: 10px;
    background: ${BRAND.lightGreen};
    overflow-wrap: anywhere;
  }

  .empty-state {
    padding: 16px;
    color: ${BRAND.muted};
    text-align: center;
  }

  .report-footer {
    margin-top: 30px;
    padding-top: 16px;
    border-top: 1px solid ${BRAND.border};
    color: ${BRAND.muted};
    font-size: 10px;
    text-align: center;
  }

  @media (max-width: 640px) {
    .report {
      margin: 0;
      padding: 14px;
    }

    .report-header {
      padding: 18px;
      flex-direction: column;
      align-items: flex-start;
    }

    .report-label,
    .report-number {
      text-align: left;
    }

    .stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .score-panel {
      align-items: flex-start;
      flex-direction: column;
      gap: 8px;
    }

    .data-table {
      font-size: 11px;
    }
  }

  @media print {
    body {
      background: #FFFFFF;
      font-size: 11px;
    }

    .report {
      max-width: none;
      margin: 0;
      padding: 0;
    }

    .report-header,
    .section-title,
    .data-table th {
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }

    .section-title {
      page-break-after: avoid;
    }

    .finding-card,
    .stat-card,
    .score-panel {
      page-break-inside: avoid;
    }
  }
</style>
</head>

<body>
<main class="report">

  <header class="report-header">
    <div>
      <div class="brand-name">BIZZCHECK</div>
      <div class="brand-tagline">${escapeHtml(BRAND.tagline)}</div>
    </div>

    <div>
      <div class="report-label">CONFIDENTIAL AUDIT REPORT</div>
      <div class="report-number">
        ${escapeHtml(data.reportNumber)}
      </div>
    </div>
  </header>

  <section class="intro">
    <h1>Restaurant Audit Report</h1>
    <p>
      Prepared on ${escapeHtml(formatDate(data.generatedAt))}
    </p>
  </section>

  <section class="section">
    <h2 class="section-title">01. Restaurant Information</h2>

    <h3 class="restaurant-name">
      ${escapeHtml(restaurant.name)}
    </h3>

    <table class="info-table">
      <tbody>
        ${renderInfoRow("Address", restaurant.address)}
        ${renderInfoRow("Registered email", restaurant.email)}
        ${renderInfoRow("Contact number", restaurant.phone)}
      </tbody>
    </table>
  </section>

  <section class="section">
    <h2 class="section-title">02. Audit Information</h2>

    <table class="info-table">
      <tbody>
        ${renderInfoRow("Audit number", audit.number)}
        ${renderInfoRow("Audit type", audit.type)}
        ${renderInfoRow("Auditor", audit.auditor)}
        ${renderInfoRow("Audit status", audit.status)}
        ${renderInfoRow("Scheduled date", audit.scheduledDate)}
        ${renderInfoRow("Started at", audit.startedAt)}
        ${renderInfoRow("Submitted at", audit.submittedAt)}
      </tbody>
    </table>

    <div class="outcome ${outcomeClass}">
      ${escapeHtml(outcomeLabel)}
    </div>
  </section>

  <section class="section">
    <h2 class="section-title">03. Executive Summary</h2>

    <div class="stats">
      ${renderStatCard(
        "Total questions",
        summary.totalQuestions
      )}

      ${renderStatCard(
        "Passed",
        summary.passedQuestions
      )}

      ${renderStatCard(
        "Failed",
        summary.failedQuestions,
        "fail"
      )}

      ${renderStatCard(
        "Not applicable",
        summary.notApplicableQuestions
      )}
    </div>

    <div class="score-panel">
      <div class="score-number">
        ${escapeHtml(summary.percentage)}%
      </div>

      <div class="score-description">
        <strong>Overall audit score</strong><br>
        Score: ${escapeHtml(summary.totalScore)}
        /
        ${escapeHtml(summary.maximumScore)}
      </div>
    </div>
  </section>

  <section class="section">
    <h2 class="section-title">04. Detailed Audit Results</h2>

    <table class="data-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Question and response</th>
          <th>Result</th>
          <th>Score</th>
        </tr>
      </thead>

      <tbody>
        ${responsesHtml}
      </tbody>
    </table>
  </section>
`;
};

// ------------------------------------------------------------
// FINDINGS SECTION
// ------------------------------------------------------------

const findingsSectionHtml = (findings = []) => `
  <section class="section">
    <h2 class="section-title">
      05. Findings and Recommendations
    </h2>

    ${renderFindings(findings)}
  </section>
`;

// ------------------------------------------------------------
// CORRECTIVE ACTION SECTION
// ------------------------------------------------------------

const correctiveActionsSectionHtml = (
  actions = []
) => `
  <section class="section">
    <h2 class="section-title">
      06. Corrective Action Plan
    </h2>

    ${renderCorrectiveActions(actions)}
  </section>
`;

// ------------------------------------------------------------
// REPORT CLOSING
// ------------------------------------------------------------

const reportClosingHtml = () => `
  <section class="section">
    <h2 class="section-title">
      07. Important Information
    </h2>

    <div style="
      padding:16px;
      background:#F7FAF8;
      border:1px solid ${BRAND.border};
      border-radius:5px;
      color:${BRAND.text};
      font-size:12px;
      line-height:1.8;
    ">
      This report records the information and responses
      supplied during the audit represented by this report.

      Audit results should be reviewed by the appropriate
      BizzCheck personnel and the restaurant representative.

      Any findings and recommendations should be assessed
      and addressed according to the applicable requirements
      and the restaurant's corrective action process.

      This report is confidential and is intended for the
      restaurant and authorized recipients.
    </div>
  </section>

  <footer class="report-footer">
    <strong>${BRAND.name}</strong><br>
    ${BRAND.tagline}<br>
    Confidential audit document •
    Generated ${escapeHtml(formatDate(new Date()))}
  </footer>
</main>
</body>
</html>
`;

// ------------------------------------------------------------
// COMPLETE REPORT BUILDER
// ------------------------------------------------------------

export const generateAuditReportTemplate = (
  input = {}
) => {
  const data =
    input.summary && input.responses
      ? input
      : prepareAuditReportData(input);

  const mainHtml = buildAuditReportHtml(data);

  const additionalSections = `
    ${findingsSectionHtml(data.findings || [])}
    ${correctiveActionsSectionHtml(
      data.correctiveActions || []
    )}
    ${reportClosingHtml()}
  `;

  // buildAuditReportHtml ends after the detailed-results
  // section and leaves the report body open.
  return mainHtml.replace(
    "</section>\n",
    "</section>\n"
  ) + additionalSections;
};

// ------------------------------------------------------------
// ALIASES FOR OTHER BACKEND MODULES
// ------------------------------------------------------------

export const createAuditReportHtml =
  generateAuditReportTemplate;

export const getAuditReportTemplate =
  generateAuditReportTemplate;

// ------------------------------------------------------------
// DEFAULT EXPORT
// ------------------------------------------------------------

export default {
  prepareAuditReportData,
  buildAuditReportHtml,
  generateAuditReportTemplate,
  createAuditReportHtml,
  getAuditReportTemplate,
};