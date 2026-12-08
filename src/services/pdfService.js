// ============================================================
// BIZZCHECK - PDF SERVICE
// File: backend/src/services/pdfService.js
// Dependency: npm install pdf-lib
// ============================================================

import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKEND_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_REPORTS_DIR = path.join(
  BACKEND_ROOT,
  "uploads",
  "reports"
);

const REPORTS_DIR = process.env.REPORTS_DIR
  ? path.resolve(process.env.REPORTS_DIR)
  : DEFAULT_REPORTS_DIR;

const PAGE = {
  width: 595.28,
  height: 841.89,
  margin: 46,
};

const COLORS = {
  dark: rgb(0.055, 0.18, 0.20),
  green: rgb(0.16, 0.56, 0.39),
  lightGreen: rgb(0.91, 0.97, 0.93),
  pale: rgb(0.95, 0.97, 0.97),
  text: rgb(0.15, 0.19, 0.20),
  muted: rgb(0.40, 0.45, 0.46),
  line: rgb(0.84, 0.88, 0.88),
  red: rgb(0.72, 0.20, 0.19),
  paleRed: rgb(0.99, 0.93, 0.92),
  amber: rgb(0.66, 0.43, 0.08),
  white: rgb(1, 1, 1),
};

const asText = (value, fallback = "—") => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return fallback;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? fallback
      : value.toLocaleDateString("en-IN");
  }

  if (typeof value === "object") {
    if (value.fullAddress) {
      return String(value.fullAddress);
    }

    if (value.name) {
      return String(value.name);
    }

    if (value.label) {
      return String(value.label);
    }

    return fallback;
  }

  return String(value);
};

const dateText = (value) => {
  if (!value) return "—";

  const date =
    value instanceof Date
      ? value
      : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const numberValue = (value, fallback = 0) => {
  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : fallback;
};

const safeFilePart = (value) =>
  String(value || "audit-report")
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90) || "audit-report";

const responseQuestion = (response) =>
  response?.questionText ||
  response?.question?.question ||
  response?.question?.title ||
  response?.snapshot?.question ||
  "Audit question";

const responseCategory = (response) =>
  response?.categoryName ||
  response?.category?.name ||
  response?.snapshot?.category ||
  "General";

const answerText = (response) => {
  const value =
    response?.normalizedAnswer ??
    response?.answer;

  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return "Not answered";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => asText(item))
      .join(", ");
  }

  if (typeof value === "object") {
    if (value.label) {
      return String(value.label);
    }

    if (value.value !== undefined) {
      return String(value.value);
    }

    try {
      return JSON.stringify(value);
    } catch {
      return "Recorded response";
    }
  }

  return String(value);
};

const resultLabel = (response) => {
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

const drawText = (
  page,
  text,
  x,
  y,
  font,
  size,
  color = COLORS.text,
  maxWidth
) => {
  const value = String(text ?? "");

  if (!maxWidth) {
    page.drawText(value, {
      x,
      y,
      size,
      font,
      color,
    });

    return y;
  }

  const words = value.split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    const candidate = line
      ? `${line} ${word}`
      : word;

    if (
      font.widthOfTextAtSize(candidate, size) <=
        maxWidth ||
      !line
    ) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }

  if (line) {
    lines.push(line);
  }

  let cursorY = y;

  for (const item of lines) {
    page.drawText(item, {
      x,
      y: cursorY,
      size,
      font,
      color,
    });

    cursorY -= size + 3;
  }

  return cursorY;
};
const drawRule = (
  page,
  y,
  x = PAGE.margin,
  width = PAGE.width - PAGE.margin * 2,
  color = COLORS.line
) => {
  page.drawLine({
    start: { x, y },
    end: { x: x + width, y },
    thickness: 0.7,
    color,
  });
};

const drawPageHeader = (
  page,
  fonts,
  reportNumber,
  title = "RESTAURANT AUDIT REPORT"
) => {
  page.drawRectangle({
    x: 0,
    y: PAGE.height - 86,
    width: PAGE.width,
    height: 86,
    color: COLORS.dark,
  });

  page.drawText("BIZZCHECK", {
    x: PAGE.margin,
    y: PAGE.height - 39,
    size: 21,
    font: fonts.bold,
    color: COLORS.white,
  });

  page.drawText("AUDIT. ASSURE. GROW.", {
    x: PAGE.margin + 1,
    y: PAGE.height - 56,
    size: 8,
    font: fonts.regular,
    color: rgb(0.76, 0.91, 0.82),
  });

  page.drawText(title, {
    x: PAGE.margin,
    y: PAGE.height - 111,
    size: 13,
    font: fonts.bold,
    color: COLORS.dark,
  });

  page.drawText(
    `Report: ${String(reportNumber || "Pending")}`,
    {
      x: PAGE.margin,
      y: PAGE.height - 128,
      size: 8,
      font: fonts.regular,
      color: COLORS.muted,
    }
  );

  return PAGE.height - 151;
};

const drawFooter = (
  page,
  fonts,
  pageNumber,
  totalPages
) => {
  drawRule(page, 34);

  page.drawText(
    "BIZZCHECK Audit • Confidential audit document",
    {
      x: PAGE.margin,
      y: 20,
      size: 7,
      font: fonts.regular,
      color: COLORS.muted,
    }
  );

  const label = `Page ${pageNumber} of ${totalPages}`;

  const width =
    fonts.regular.widthOfTextAtSize(label, 7);

  page.drawText(label, {
    x: PAGE.width - PAGE.margin - width,
    y: 20,
    size: 7,
    font: fonts.regular,
    color: COLORS.muted,
  });
};

const drawSectionTitle = (
  page,
  title,
  x,
  y,
  fonts,
  width = PAGE.width - PAGE.margin * 2
) => {
  page.drawRectangle({
    x,
    y: y - 5,
    width,
    height: 22,
    color: COLORS.lightGreen,
  });

  page.drawText(title, {
    x: x + 9,
    y: y + 2,
    size: 9,
    font: fonts.bold,
    color: COLORS.dark,
  });

  return y - 20;
};

const drawLabelValue = (
  page,
  label,
  value,
  x,
  y,
  fonts,
  width = 245
) => {
  page.drawText(String(label).toUpperCase(), {
    x,
    y,
    size: 6.7,
    font: fonts.bold,
    color: COLORS.muted,
  });

  return drawText(
    page,
    asText(value),
    x,
    y - 13,
    fonts.regular,
    9,
    COLORS.text,
    width
  );
};

const drawWatermark = (page, fonts) => {
  const watermarkText = "BIZZCHECK";
  const watermarkSize = 48;
  const watermarkWidth = fonts.bold.widthOfTextAtSize(
    watermarkText,
    watermarkSize
  );

  page.drawText(watermarkText, {
    x: (PAGE.width - watermarkWidth) / 2 - 8,
    y: PAGE.height / 2 - 15,
    size: watermarkSize,
    font: fonts.bold,
    color: rgb(0.78, 0.83, 0.82),
    opacity: 0.22,
    rotate: degrees(45),
  });
};

const addPage = (
  pdfDoc,
  fonts,
  reportNumber,
  title
) => {
  const page = pdfDoc.addPage([
    PAGE.width,
    PAGE.height,
  ]);

  drawWatermark(page, fonts);

  const y = drawPageHeader(
    page,
    fonts,
    reportNumber,
    title
  );

  return { page, y };
};

const getEvidenceForResponse = (
  response,
  allEvidence
) => {
  const responseQuestionId = String(
    response?.question?._id ||
    response?.question ||
    response?.questionId ||
    ""
  );

  const embedded = Array.isArray(response?.evidence)
    ? response.evidence
    : [];

  const matching = allEvidence.filter((item) => {
    const evidenceQuestionId = String(
      item?.question?._id ||
      item?.question ||
      item?.questionId ||
      ""
    );

    return (
      responseQuestionId &&
      evidenceQuestionId &&
      responseQuestionId === evidenceQuestionId
    );
  });

  return [...embedded, ...matching].filter(
    (item, index, array) =>
      array.findIndex(
        (other) =>
          String(
            other?._id ||
            other?.fileUrl ||
            other?.url ||
            other
          ) ===
          String(
            item?._id ||
            item?.fileUrl ||
            item?.url ||
            item
          )
      ) === index
  );
};

const embedEvidenceImage = async (
  pdfDoc,
  evidenceItem
) => {
  const rawPath =
    evidenceItem?.filePath ||
    evidenceItem?.localPath ||
    evidenceItem?.path ||
    null;

  if (!rawPath) {
    return null;
  }

  const candidate = path.isAbsolute(rawPath)
    ? rawPath
    : path.resolve(BACKEND_ROOT, rawPath);

  try {
    const bytes = await fs.readFile(candidate);
    const extension = path.extname(candidate)
      .toLowerCase();

    if (
      extension === ".jpg" ||
      extension === ".jpeg"
    ) {
      return await pdfDoc.embedJpg(bytes);
    }

    if (extension === ".png") {
      return await pdfDoc.embedPng(bytes);
    }
  } catch {
    // Missing or remote evidence files are skipped.
  }

  return null;
};

/**
 * Generate a professional, multi-page BizzCheck audit report.
 *
 * Required:
 *   audit
 *
 * Optional:
 *   restaurant, responses, evidence, findings,
 *   correctiveActions, reportNumber, outputDir,
 *   publicBaseUrl
 */
export const generateAuditPdf = async ({
  audit,
  restaurant = {},
  responses = [],
  evidence = [],
  findings = [],
  correctiveActions = [],
  reportNumber,
  outputDir = REPORTS_DIR,
  publicBaseUrl =
    process.env.PUBLIC_BASE_URL || "",
} = {}) => {
  if (!audit) {
    throw new Error(
      "generateAuditPdf requires an audit object."
    );
  }

  await fs.mkdir(outputDir, {
    recursive: true,
  });

  const pdfDoc = await PDFDocument.create();

  const auditId = String(
    audit._id || audit.id || "audit"
  );

  const reportId =
    reportNumber ||
    `RPT-${new Date().getFullYear()}-${Date.now()}`;

  pdfDoc.setTitle(
    `BizzCheck Restaurant Audit Report - ${reportId}`
  );

  pdfDoc.setAuthor("BizzCheck");
  pdfDoc.setSubject(
    "Restaurant audit results and findings"
  );
  pdfDoc.setCreator("BizzCheck Audit Platform");

  const fonts = {
    regular: await pdfDoc.embedFont(
      StandardFonts.Helvetica
    ),
    bold: await pdfDoc.embedFont(
      StandardFonts.HelveticaBold
    ),
    italic: await pdfDoc.embedFont(
      StandardFonts.HelveticaOblique
    ),
  };

  const fileName =
    `${safeFilePart(reportId)}-` +
    `${safeFilePart(audit.auditNumber || auditId)}.pdf`;

  const filePath = path.join(
    outputDir,
    fileName
  );

  const restaurantName =
    restaurant?.businessName ||
    restaurant?.restaurantName ||
    restaurant?.name ||
    audit.restaurantName ||
    "Restaurant";

  const restaurantAddress =
    restaurant?.address?.fullAddress ||
    restaurant?.fullAddress ||
    (
      typeof restaurant?.address === "string"
        ? restaurant.address
        : ""
    ) ||
    audit.restaurantAddress ||
    "";

  const restaurantEmail =
    restaurant?.email ||
    audit.restaurantEmail ||
    "";

  const restaurantPhone =
    restaurant?.phone ||
    audit.restaurantPhone ||
    "";

  const auditorName =
    audit.auditorName ||
    audit.auditor?.fullName ||
    audit.auditor?.name ||
    "Assigned auditor";

  const scheduledDate = dateText(
    audit.scheduledDate
  );

  const submittedDate = dateText(
    audit.submittedAt ||
    audit.completedAt ||
    new Date()
  );

  const allResponses = Array.isArray(responses)
    ? responses
    : [];

  const allEvidence = Array.isArray(evidence)
    ? evidence
    : [];

  const failResponses = allResponses.filter(
    (item) => resultLabel(item) === "FAIL"
  );

  const passResponses = allResponses.filter(
    (item) => resultLabel(item) === "PASS"
  );

  const naResponses = allResponses.filter(
    (item) => resultLabel(item) === "N/A"
  );

  const answeredCount = allResponses.filter(
    (item) =>
      answerText(item) !== "Not answered"
  ).length;

  const totalQuestions = numberValue(
    audit.totalQuestions,
    allResponses.length
  );

  const passedCount = numberValue(
    audit.passedQuestions,
    passResponses.length
  );

  const failedCount = numberValue(
    audit.failedQuestions,
    failResponses.length
  );

  const notApplicableCount = numberValue(
    audit.notApplicableQuestions,
    naResponses.length
  );

  const totalScore = numberValue(
    audit.totalScore,
    allResponses.reduce(
      (sum, item) =>
        sum + numberValue(item.score),
      0
    )
  );

  const maximumScore = numberValue(
    audit.maximumScore,
    allResponses.reduce(
      (sum, item) =>
        sum + numberValue(item.maxScore),
      0
    )
  );

  const percentage = numberValue(
    audit.percentage,
    maximumScore > 0
      ? Math.round(
          (totalScore / maximumScore) * 100
        )
      : 0
  );

  const outcome = String(
    audit.result ||
    (failedCount > 0 ? "needs_review" : "passed")
  )
    .replaceAll("_", " ")
    .toUpperCase();

  // ----------------------------------------------------------
  // PAGE 1: EXECUTIVE SUMMARY
  // ----------------------------------------------------------

  let { page, y } = addPage(
    pdfDoc,
    fonts,
    reportId,
    "EXECUTIVE SUMMARY"
  );

  page.drawRectangle({
    x: PAGE.margin,
    y: y - 75,
    width: PAGE.width - PAGE.margin * 2,
    height: 67,
    color: COLORS.pale,
    borderColor: COLORS.line,
    borderWidth: 0.7,
  });

  page.drawText(restaurantName, {
    x: PAGE.margin + 12,
    y: y - 29,
    size: 16,
    font: fonts.bold,
    color: COLORS.dark,
  });

  drawText(
    page,
    restaurantAddress,
    PAGE.margin + 12,
    y - 45,
    fonts.regular,
    8,
    COLORS.muted,
    330
  );

  const outcomeColor =
    failedCount > 0
      ? COLORS.red
      : COLORS.green;

  page.drawRectangle({
    x: PAGE.width - PAGE.margin - 110,
    y: y - 47,
    width: 98,
    height: 28,
    color:
      failedCount > 0
        ? COLORS.paleRed
        : COLORS.lightGreen,
  });

  page.drawText(outcome.slice(0, 19), {
    x: PAGE.width - PAGE.margin - 104,
    y: y - 36,
    size: 8,
    font: fonts.bold,
    color: outcomeColor,
  });

  y -= 94;

  // Audit details
  y = drawSectionTitle(
    page,
    "AUDIT DETAILS",
    PAGE.margin,
    y,
    fonts
  );

  const col2 = PAGE.margin + 260;

  drawLabelValue(
    page,
    "Audit number",
    audit.auditNumber || auditId,
    PAGE.margin + 8,
    y - 3,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Audit type",
    audit.auditType || audit.type,
    col2,
    y - 3,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Auditor",
    auditorName,
    PAGE.margin + 8,
    y - 42,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Audit status",
    audit.status,
    col2,
    y - 42,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Scheduled",
    scheduledDate,
    PAGE.margin + 8,
    y - 81,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Submitted",
    submittedDate,
    col2,
    y - 81,
    fonts,
    235
  );

  y -= 127;

  // Restaurant contact
  y = drawSectionTitle(
    page,
    "RESTAURANT CONTACT",
    PAGE.margin,
    y,
    fonts
  );

  drawLabelValue(
    page,
    "Email",
    restaurantEmail,
    PAGE.margin + 8,
    y - 3,
    fonts,
    235
  );

  drawLabelValue(
    page,
    "Phone",
    restaurantPhone,
    col2,
    y - 3,
    fonts,
    235
  );

  y -= 44;

  // Results overview
  y = drawSectionTitle(
    page,
    "RESULTS AT A GLANCE",
    PAGE.margin,
    y,
    fonts
  );

  const stats = [
    ["Questions", totalQuestions],
    ["Passed", passedCount],
    ["Failed", failedCount],
    ["Not applicable", notApplicableCount],
  ];

  const statGap = 8;

  const statWidth =
    (
      PAGE.width -
      PAGE.margin * 2 -
      statGap * 3
    ) / 4;

  stats.forEach(([label, value], index) => {
    const x =
      PAGE.margin +
      index * (statWidth + statGap);

    page.drawRectangle({
      x,
      y: y - 48,
      width: statWidth,
      height: 43,
      color:
        index === 2 && Number(value) > 0
          ? COLORS.paleRed
          : COLORS.pale,
      borderColor: COLORS.line,
      borderWidth: 0.5,
    });

    page.drawText(String(value), {
      x: x + 9,
      y: y - 25,
      size: 16,
      font: fonts.bold,
      color:
        index === 2 && Number(value) > 0
          ? COLORS.red
          : COLORS.dark,
    });

    page.drawText(label, {
      x: x + 9,
      y: y - 39,
      size: 7,
      font: fonts.regular,
      color: COLORS.muted,
    });
  });

  y -= 66;

  // Overall score
  page.drawRectangle({
    x: PAGE.margin,
    y: y - 55,
    width: PAGE.width - PAGE.margin * 2,
    height: 50,
    color: COLORS.lightGreen,
  });

  page.drawText("OVERALL SCORE", {
    x: PAGE.margin + 12,
    y: y - 22,
    size: 8,
    font: fonts.bold,
    color: COLORS.dark,
  });

  page.drawText(`${Math.round(percentage)}%`, {
    x: PAGE.margin + 12,
    y: y - 44,
    size: 20,
    font: fonts.bold,
    color: COLORS.green,
  });

  page.drawText(
    `Score: ${totalScore} / ${maximumScore}`,
    {
      x: PAGE.margin + 130,
      y: y - 32,
      size: 10,
      font: fonts.regular,
      color: COLORS.text,
    }
  );

  page.drawText(
    `Responses recorded: ${answeredCount} of ${allResponses.length}`,
    {
      x: PAGE.margin + 300,
      y: y - 32,
      size: 8,
      font: fonts.regular,
      color: COLORS.muted,
    }
  );

    // ----------------------------------------------------------
  // PAGE 2+: DETAILED QUESTION RESPONSES
  // ----------------------------------------------------------

  let detailPage = null;
  let detailY = 0;

  const ensureDetailSpace = (required = 110) => {
    if (
      !detailPage ||
      detailY < PAGE.margin + required
    ) {
      const created = addPage(
        pdfDoc,
        fonts,
        reportId,
        "DETAILED QUESTION RESPONSES"
      );

      detailPage = created.page;
      detailY = created.y;

      detailY = drawSectionTitle(
        detailPage,
        "QUESTION-BY-QUESTION RESULTS",
        PAGE.margin,
        detailY,
        fonts
      );
    }
  };

  for (
    let index = 0;
    index < allResponses.length;
    index += 1
  ) {
    const response = allResponses[index];

    const question = responseQuestion(response);
    const category = responseCategory(response);
    const answer = answerText(response);
    const result = resultLabel(response);

    const comment =
      response?.comment ||
      response?.notes ||
      "";

    const score =
      response?.score === undefined ||
      response?.score === null
        ? "—"
        : `${numberValue(response.score)} / ${numberValue(response.maxScore)}`;

    ensureDetailSpace(110);

    const cardHeight = comment ? 100 : 82;
    const cardTop = detailY;

    const resultColor =
      result === "FAIL"
        ? COLORS.red
        : result === "PASS"
          ? COLORS.green
          : COLORS.muted;

    detailPage.drawRectangle({
      x: PAGE.margin,
      y: cardTop - cardHeight,
      width: PAGE.width - PAGE.margin * 2,
      height: cardHeight - 5,
      color:
        result === "FAIL"
          ? COLORS.paleRed
          : COLORS.white,
      borderColor: COLORS.line,
      borderWidth: 0.6,
    });

    detailPage.drawText(
      `${index + 1}. ${category}`,
      {
        x: PAGE.margin + 9,
        y: cardTop - 17,
        size: 7,
        font: fonts.bold,
        color: COLORS.green,
      }
    );

    const resultWidth =
      fonts.bold.widthOfTextAtSize(result, 7);

    detailPage.drawText(result, {
      x:
        PAGE.width -
        PAGE.margin -
        resultWidth -
        10,
      y: cardTop - 17,
      size: 7,
      font: fonts.bold,
      color: resultColor,
    });

    let questionY = drawText(
      detailPage,
      question,
      PAGE.margin + 9,
      cardTop - 33,
      fonts.bold,
      8.5,
      COLORS.text,
      PAGE.width - PAGE.margin * 2 - 20
    );

    questionY -= 3;

    questionY = drawText(
      detailPage,
      `Answer: ${answer}`,
      PAGE.margin + 9,
      questionY,
      fonts.regular,
      7.5,
      COLORS.text,
      PAGE.width - PAGE.margin * 2 - 20
    );

    if (comment) {
      drawText(
        detailPage,
        `Comment: ${comment}`,
        PAGE.margin + 9,
        questionY - 3,
        fonts.regular,
        7,
        COLORS.muted,
        PAGE.width - PAGE.margin * 2 - 20
      );
    }

    detailPage.drawText(
      `Score: ${score}`,
      {
        x: PAGE.margin + 9,
        y: cardTop - cardHeight + 9,
        size: 7,
        font: fonts.regular,
        color: COLORS.muted,
      }
    );

    detailY = cardTop - cardHeight - 8;
  }

  // ----------------------------------------------------------
  // FINDINGS AND RECOMMENDATIONS
  // ----------------------------------------------------------

  const actualFindings =
    Array.isArray(findings) && findings.length
      ? findings
      : failResponses.map((response, index) => ({
          findingNumber: index + 1,
          title: responseQuestion(response),
          categoryName: responseCategory(response),
          description: response.comment || "",
          severity: "medium",
          status: "open",
        }));

  if (actualFindings.length) {
    let findingsPage = null;
    let findingsY = 0;

    const ensureFindingSpace = (required = 100) => {
      if (
        !findingsPage ||
        findingsY < PAGE.margin + required
      ) {
        const created = addPage(
          pdfDoc,
          fonts,
          reportId,
          "FINDINGS AND RECOMMENDATIONS"
        );

        findingsPage = created.page;
        findingsY = created.y;

        findingsY = drawSectionTitle(
          findingsPage,
          "OBSERVATIONS REQUIRING ATTENTION",
          PAGE.margin,
          findingsY,
          fonts
        );
      }
    };

    for (
      let index = 0;
      index < actualFindings.length;
      index += 1
    ) {
      const finding = actualFindings[index];

      ensureFindingSpace(100);

      const title =
        finding.title ||
        finding.questionText ||
        finding.question ||
        `Finding ${index + 1}`;

      const description =
        finding.description ||
        finding.comment ||
        finding.recommendation ||
        "No additional description was provided.";

      const severity = asText(
        finding.severity,
        "Medium"
      ).toUpperCase();

      const height = 82;

      findingsPage.drawRectangle({
        x: PAGE.margin,
        y: findingsY - height,
        width: PAGE.width - PAGE.margin * 2,
        height: height - 5,
        color: COLORS.paleRed,
        borderColor: COLORS.line,
        borderWidth: 0.5,
      });

      findingsPage.drawText(
        `Finding ${finding.findingNumber || index + 1}: ${asText(
          finding.categoryName || finding.category,
          "General"
        )}`,
        {
          x: PAGE.margin + 9,
          y: findingsY - 17,
          size: 8,
          font: fonts.bold,
          color: COLORS.red,
        }
      );

      const severityWidth =
        fonts.bold.widthOfTextAtSize(severity, 6.5);

      findingsPage.drawText(severity, {
        x:
          PAGE.width -
          PAGE.margin -
          severityWidth -
          10,
        y: findingsY - 17,
        size: 6.5,
        font: fonts.bold,
        color: COLORS.red,
      });

      const titleY = drawText(
        findingsPage,
        title,
        PAGE.margin + 9,
        findingsY - 32,
        fonts.bold,
        8,
        COLORS.text,
        PAGE.width - PAGE.margin * 2 - 20
      );

      drawText(
        findingsPage,
        description,
        PAGE.margin + 9,
        titleY - 3,
        fonts.regular,
        7,
        COLORS.text,
        PAGE.width - PAGE.margin * 2 - 20
      );

      findingsY -= height + 7;
    }
  }

  // ----------------------------------------------------------
  // CORRECTIVE ACTION TRACKER
  // ----------------------------------------------------------

  if (
    Array.isArray(correctiveActions) &&
    correctiveActions.length
  ) {
    let actionPage = null;
    let actionY = 0;

    const ensureActionSpace = () => {
      if (
        !actionPage ||
        actionY < PAGE.margin + 80
      ) {
        const created = addPage(
          pdfDoc,
          fonts,
          reportId,
          "CORRECTIVE ACTION TRACKER"
        );

        actionPage = created.page;
        actionY = created.y;

        actionY = drawSectionTitle(
          actionPage,
          "CORRECTIVE ACTIONS",
          PAGE.margin,
          actionY,
          fonts
        );
      }
    };

    correctiveActions.forEach((action, index) => {
      ensureActionSpace();

      const height = 58;

      actionPage.drawRectangle({
        x: PAGE.margin,
        y: actionY - height,
        width: PAGE.width - PAGE.margin * 2,
        height: height - 5,
        color: COLORS.pale,
        borderColor: COLORS.line,
        borderWidth: 0.5,
      });

      drawText(
        actionPage,
        `${index + 1}. ${
          action.title ||
          action.description ||
          "Corrective action"
        }`,
        PAGE.margin + 9,
        actionY - 17,
        fonts.bold,
        8,
        COLORS.text,
        PAGE.width - PAGE.margin * 2 - 20
      );

      drawText(
        actionPage,
        `Status: ${asText(action.status, "Open")}   •   Due: ${dateText(action.dueDate)}`,
        PAGE.margin + 9,
        actionY - 34,
        fonts.regular,
        7,
        COLORS.muted,
        PAGE.width - PAGE.margin * 2 - 20
      );

      actionY -= height + 7;
    });
  }
    // ----------------------------------------------------------
  // EVIDENCE REGISTER
  // ----------------------------------------------------------

  if (allEvidence.length) {
    let evidencePage = null;
    let evidenceY = 0;

    const ensureEvidenceSpace = (required = 65) => {
      if (
        !evidencePage ||
        evidenceY < PAGE.margin + required
      ) {
        const created = addPage(
          pdfDoc,
          fonts,
          reportId,
          "EVIDENCE REGISTER"
        );

        evidencePage = created.page;
        evidenceY = created.y;

        evidenceY = drawSectionTitle(
          evidencePage,
          "EVIDENCE SUBMITTED",
          PAGE.margin,
          evidenceY,
          fonts
        );
      }
    };

    for (
      let index = 0;
      index < allEvidence.length;
      index += 1
    ) {
      const item = allEvidence[index];

      ensureEvidenceSpace(65);

      const label =
        item.title ||
        item.originalName ||
        item.fileName ||
        item.evidenceNumber ||
        `Evidence ${index + 1}`;

      const url =
        item.fileUrl ||
        item.url ||
        "";

      evidencePage.drawRectangle({
        x: PAGE.margin,
        y: evidenceY - 42,
        width: PAGE.width - PAGE.margin * 2,
        height: 37,
        color: COLORS.pale,
        borderColor: COLORS.line,
        borderWidth: 0.5,
      });

      drawText(
        evidencePage,
        `${index + 1}. ${label}`,
        PAGE.margin + 9,
        evidenceY - 16,
        fonts.bold,
        7.5,
        COLORS.text,
        PAGE.width - PAGE.margin * 2 - 20
      );

      drawText(
        evidencePage,
        `Type: ${asText(item.type, "file")} • Status: ${asText(item.status, "uploaded")}`,
        PAGE.margin + 9,
        evidenceY - 29,
        fonts.regular,
        6.5,
        COLORS.muted,
        PAGE.width - PAGE.margin * 2 - 20
      );

      if (url) {
        const shownUrl =
          String(url).length > 70
            ? `${String(url).slice(0, 67)}...`
            : String(url);

        drawText(
          evidencePage,
          shownUrl,
          PAGE.margin + 355,
          evidenceY - 20,
          fonts.regular,
          5.5,
          COLORS.muted,
          145
        );
      }

      evidenceY -= 49;

      // Embed local JPG/PNG files when available.
      // Remote URLs are listed but are not downloaded here.
      const image = await embedEvidenceImage(
        pdfDoc,
        item
      );

      if (image) {
        ensureEvidenceSpace(120);

        const maxWidth = 160;
        const maxHeight = 105;

        const dimensions = image.scale(
          Math.min(
            maxWidth / image.width,
            maxHeight / image.height
          )
        );

        evidencePage.drawImage(image, {
          x: PAGE.margin + 9,
          y: evidenceY - dimensions.height,
          width: dimensions.width,
          height: dimensions.height,
        });

        evidenceY -= dimensions.height + 12;
      }
    }
  }

  // ----------------------------------------------------------
  // PAGE NUMBERS
  // ----------------------------------------------------------

  const pages = pdfDoc.getPages();

  pages.forEach((currentPage, index) => {
    drawFooter(
      currentPage,
      fonts,
      index + 1,
      pages.length
    );
  });

  // ----------------------------------------------------------
  // SAVE PDF FILE
  // ----------------------------------------------------------

  const bytes = await pdfDoc.save();

  await fs.writeFile(filePath, bytes);

  const normalizedPublicBase = String(
    publicBaseUrl || ""
  ).replace(/\/+$/, "");

  const fileUrl = normalizedPublicBase
    ? `${normalizedPublicBase}/uploads/reports/${encodeURIComponent(fileName)}`
    : `/uploads/reports/${encodeURIComponent(fileName)}`;

  return {
    fileName,
    filePath,
    fileUrl,
    mimeType: "application/pdf",
    size: bytes.length,
    reportNumber: reportId,
    pageCount: pages.length,
    generatedAt: new Date(),
  };
};

// ------------------------------------------------------------
// EXPORTS
// ------------------------------------------------------------

export const generatePdfReport = generateAuditPdf;

export default {
  generateAuditPdf,
  generatePdfReport,
};






























// // ============================================================
// // BIZZCHECK - PDF SERVICE
// // File: backend/src/services/pdfService.js
// // Dependency: npm install pdf-lib
// // ============================================================

// import fs from "fs/promises";
// import path from "path";
// import { fileURLToPath } from "url";
// import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// const BACKEND_ROOT = path.resolve(__dirname, "../../..");

// const DEFAULT_REPORTS_DIR = path.join(
//   BACKEND_ROOT,
//   "uploads",
//   "reports"
// );

// const REPORTS_DIR = process.env.REPORTS_DIR
//   ? path.resolve(process.env.REPORTS_DIR)
//   : DEFAULT_REPORTS_DIR;

// const PAGE = {
//   width: 595.28,
//   height: 841.89,
//   margin: 46,
// };

// const COLORS = {
//   dark: rgb(0.055, 0.18, 0.20),
//   green: rgb(0.16, 0.56, 0.39),
//   lightGreen: rgb(0.91, 0.97, 0.93),
//   pale: rgb(0.95, 0.97, 0.97),
//   text: rgb(0.15, 0.19, 0.20),
//   muted: rgb(0.40, 0.45, 0.46),
//   line: rgb(0.84, 0.88, 0.88),
//   red: rgb(0.72, 0.20, 0.19),
//   paleRed: rgb(0.99, 0.93, 0.92),
//   amber: rgb(0.66, 0.43, 0.08),
//   white: rgb(1, 1, 1),
// };

// const asText = (value, fallback = "—") => {
//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return fallback;
//   }

//   if (value instanceof Date) {
//     return Number.isNaN(value.getTime())
//       ? fallback
//       : value.toLocaleDateString("en-IN");
//   }

//   if (typeof value === "object") {
//     if (value.fullAddress) {
//       return String(value.fullAddress);
//     }

//     if (value.name) {
//       return String(value.name);
//     }

//     if (value.label) {
//       return String(value.label);
//     }

//     return fallback;
//   }

//   return String(value);
// };

// const dateText = (value) => {
//   if (!value) return "—";

//   const date =
//     value instanceof Date
//       ? value
//       : new Date(value);

//   if (Number.isNaN(date.getTime())) {
//     return "—";
//   }

//   return date.toLocaleString("en-IN", {
//     day: "2-digit",
//     month: "short",
//     year: "numeric",
//     hour: "2-digit",
//     minute: "2-digit",
//   });
// };

// const numberValue = (value, fallback = 0) => {
//   const parsed = Number(value);

//   return Number.isFinite(parsed)
//     ? parsed
//     : fallback;
// };

// const safeFilePart = (value) =>
//   String(value || "audit-report")
//     .replace(/[^a-z0-9-_]+/gi, "-")
//     .replace(/-+/g, "-")
//     .replace(/^-|-$/g, "")
//     .slice(0, 90) || "audit-report";

// const responseQuestion = (response) =>
//   response?.questionText ||
//   response?.question?.question ||
//   response?.question?.title ||
//   response?.snapshot?.question ||
//   "Audit question";

// const responseCategory = (response) =>
//   response?.categoryName ||
//   response?.category?.name ||
//   response?.snapshot?.category ||
//   "General";

// const answerText = (response) => {
//   const value =
//     response?.normalizedAnswer ??
//     response?.answer;

//   if (
//     value === undefined ||
//     value === null ||
//     value === ""
//   ) {
//     return "Not answered";
//   }

//   if (typeof value === "boolean") {
//     return value ? "Yes" : "No";
//   }

//   if (Array.isArray(value)) {
//     return value
//       .map((item) => asText(item))
//       .join(", ");
//   }

//   if (typeof value === "object") {
//     if (value.label) {
//       return String(value.label);
//     }

//     if (value.value !== undefined) {
//       return String(value.value);
//     }

//     try {
//       return JSON.stringify(value);
//     } catch {
//       return "Recorded response";
//     }
//   }

//   return String(value);
// };

// const resultLabel = (response) => {
//   const result = String(
//     response?.result ||
//     response?.status ||
//     ""
//   ).toLowerCase();

//   if (
//     ["pass", "passed", "approved"].includes(result)
//   ) {
//     return "PASS";
//   }

//   if (
//     [
//       "fail",
//       "failed",
//       "rejected",
//       "needs_review",
//     ].includes(result)
//   ) {
//     return "FAIL";
//   }

//   if (
//     ["not_applicable", "n/a", "na"].includes(result)
//   ) {
//     return "N/A";
//   }

//   if (
//     ["pending", "unanswered"].includes(result)
//   ) {
//     return "PENDING";
//   }

//   return result
//     ? result.toUpperCase().replaceAll("_", " ")
//     : "REVIEW";
// };

// const drawText = (
//   page,
//   text,
//   x,
//   y,
//   font,
//   size,
//   color = COLORS.text,
//   maxWidth
// ) => {
//   const value = String(text ?? "");

//   if (!maxWidth) {
//     page.drawText(value, {
//       x,
//       y,
//       size,
//       font,
//       color,
//     });

//     return y;
//   }

//   const words = value.split(/\s+/);
//   const lines = [];
//   let line = "";

//   for (const word of words) {
//     const candidate = line
//       ? `${line} ${word}`
//       : word;

//     if (
//       font.widthOfTextAtSize(candidate, size) <=
//         maxWidth ||
//       !line
//     ) {
//       line = candidate;
//     } else {
//       lines.push(line);
//       line = word;
//     }
//   }

//   if (line) {
//     lines.push(line);
//   }

//   let cursorY = y;

//   for (const item of lines) {
//     page.drawText(item, {
//       x,
//       y: cursorY,
//       size,
//       font,
//       color,
//     });

//     cursorY -= size + 3;
//   }

//   return cursorY;
// };
// const drawRule = (
//   page,
//   y,
//   x = PAGE.margin,
//   width = PAGE.width - PAGE.margin * 2,
//   color = COLORS.line
// ) => {
//   page.drawLine({
//     start: { x, y },
//     end: { x: x + width, y },
//     thickness: 0.7,
//     color,
//   });
// };

// const drawPageHeader = (
//   page,
//   fonts,
//   reportNumber,
//   title = "RESTAURANT AUDIT REPORT"
// ) => {
//   page.drawRectangle({
//     x: 0,
//     y: PAGE.height - 86,
//     width: PAGE.width,
//     height: 86,
//     color: COLORS.dark,
//   });

//   page.drawText("BIZZCHECK", {
//     x: PAGE.margin,
//     y: PAGE.height - 39,
//     size: 21,
//     font: fonts.bold,
//     color: COLORS.white,
//   });

//   page.drawText("AUDIT. ASSURE. GROW.", {
//     x: PAGE.margin + 1,
//     y: PAGE.height - 56,
//     size: 8,
//     font: fonts.regular,
//     color: rgb(0.76, 0.91, 0.82),
//   });

//   page.drawText(title, {
//     x: PAGE.margin,
//     y: PAGE.height - 111,
//     size: 13,
//     font: fonts.bold,
//     color: COLORS.dark,
//   });

//   page.drawText(
//     `Report: ${String(reportNumber || "Pending")}`,
//     {
//       x: PAGE.margin,
//       y: PAGE.height - 128,
//       size: 8,
//       font: fonts.regular,
//       color: COLORS.muted,
//     }
//   );

//   return PAGE.height - 151;
// };

// const drawFooter = (
//   page,
//   fonts,
//   pageNumber,
//   totalPages
// ) => {
//   drawRule(page, 34);

//   page.drawText(
//     "Confidential audit document • Prepared by BizzCheck",
//     {
//       x: PAGE.margin,
//       y: 20,
//       size: 7,
//       font: fonts.regular,
//       color: COLORS.muted,
//     }
//   );

//   const label = `Page ${pageNumber} of ${totalPages}`;

//   const width =
//     fonts.regular.widthOfTextAtSize(label, 7);

//   page.drawText(label, {
//     x: PAGE.width - PAGE.margin - width,
//     y: 20,
//     size: 7,
//     font: fonts.regular,
//     color: COLORS.muted,
//   });
// };

// const drawSectionTitle = (
//   page,
//   title,
//   x,
//   y,
//   fonts,
//   width = PAGE.width - PAGE.margin * 2
// ) => {
//   page.drawRectangle({
//     x,
//     y: y - 5,
//     width,
//     height: 22,
//     color: COLORS.lightGreen,
//   });

//   page.drawText(title, {
//     x: x + 9,
//     y: y + 2,
//     size: 9,
//     font: fonts.bold,
//     color: COLORS.dark,
//   });

//   return y - 20;
// };

// const drawLabelValue = (
//   page,
//   label,
//   value,
//   x,
//   y,
//   fonts,
//   width = 245
// ) => {
//   page.drawText(String(label).toUpperCase(), {
//     x,
//     y,
//     size: 6.7,
//     font: fonts.bold,
//     color: COLORS.muted,
//   });

//   return drawText(
//     page,
//     asText(value),
//     x,
//     y - 13,
//     fonts.regular,
//     9,
//     COLORS.text,
//     width
//   );
// };

// const addPage = (
//   pdfDoc,
//   fonts,
//   reportNumber,
//   title
// ) => {
//   const page = pdfDoc.addPage([
//     PAGE.width,
//     PAGE.height,
//   ]);

//   const y = drawPageHeader(
//     page,
//     fonts,
//     reportNumber,
//     title
//   );

//   return { page, y };
// };

// const getEvidenceForResponse = (
//   response,
//   allEvidence
// ) => {
//   const responseQuestionId = String(
//     response?.question?._id ||
//     response?.question ||
//     response?.questionId ||
//     ""
//   );

//   const embedded = Array.isArray(response?.evidence)
//     ? response.evidence
//     : [];

//   const matching = allEvidence.filter((item) => {
//     const evidenceQuestionId = String(
//       item?.question?._id ||
//       item?.question ||
//       item?.questionId ||
//       ""
//     );

//     return (
//       responseQuestionId &&
//       evidenceQuestionId &&
//       responseQuestionId === evidenceQuestionId
//     );
//   });

//   return [...embedded, ...matching].filter(
//     (item, index, array) =>
//       array.findIndex(
//         (other) =>
//           String(
//             other?._id ||
//             other?.fileUrl ||
//             other?.url ||
//             other
//           ) ===
//           String(
//             item?._id ||
//             item?.fileUrl ||
//             item?.url ||
//             item
//           )
//       ) === index
//   );
// };

// const embedEvidenceImage = async (
//   pdfDoc,
//   evidenceItem
// ) => {
//   const rawPath =
//     evidenceItem?.filePath ||
//     evidenceItem?.localPath ||
//     evidenceItem?.path ||
//     null;

//   if (!rawPath) {
//     return null;
//   }

//   const candidate = path.isAbsolute(rawPath)
//     ? rawPath
//     : path.resolve(BACKEND_ROOT, rawPath);

//   try {
//     const bytes = await fs.readFile(candidate);
//     const extension = path.extname(candidate)
//       .toLowerCase();

//     if (
//       extension === ".jpg" ||
//       extension === ".jpeg"
//     ) {
//       return await pdfDoc.embedJpg(bytes);
//     }

//     if (extension === ".png") {
//       return await pdfDoc.embedPng(bytes);
//     }
//   } catch {
//     // Missing or remote evidence files are skipped.
//   }

//   return null;
// };

// /**
//  * Generate a professional, multi-page BizzCheck audit report.
//  *
//  * Required:
//  *   audit
//  *
//  * Optional:
//  *   restaurant, responses, evidence, findings,
//  *   correctiveActions, reportNumber, outputDir,
//  *   publicBaseUrl
//  */
// export const generateAuditPdf = async ({
//   audit,
//   restaurant = {},
//   responses = [],
//   evidence = [],
//   findings = [],
//   correctiveActions = [],
//   reportNumber,
//   outputDir = REPORTS_DIR,
//   publicBaseUrl =
//     process.env.PUBLIC_BASE_URL || "",
// } = {}) => {
//   if (!audit) {
//     throw new Error(
//       "generateAuditPdf requires an audit object."
//     );
//   }

//   await fs.mkdir(outputDir, {
//     recursive: true,
//   });

//   const pdfDoc = await PDFDocument.create();

//   const auditId = String(
//     audit._id || audit.id || "audit"
//   );

//   const reportId =
//     reportNumber ||
//     `RPT-${new Date().getFullYear()}-${Date.now()}`;

//   pdfDoc.setTitle(
//     `BizzCheck Restaurant Audit Report - ${reportId}`
//   );

//   pdfDoc.setAuthor("BizzCheck");
//   pdfDoc.setSubject(
//     "Restaurant audit results and findings"
//   );
//   pdfDoc.setCreator("BizzCheck Audit Platform");

//   const fonts = {
//     regular: await pdfDoc.embedFont(
//       StandardFonts.Helvetica
//     ),
//     bold: await pdfDoc.embedFont(
//       StandardFonts.HelveticaBold
//     ),
//     italic: await pdfDoc.embedFont(
//       StandardFonts.HelveticaOblique
//     ),
//   };

//   const fileName =
//     `${safeFilePart(reportId)}-` +
//     `${safeFilePart(audit.auditNumber || auditId)}.pdf`;

//   const filePath = path.join(
//     outputDir,
//     fileName
//   );

//   const restaurantName =
//     restaurant?.businessName ||
//     restaurant?.restaurantName ||
//     restaurant?.name ||
//     audit.restaurantName ||
//     "Restaurant";

//   const restaurantAddress =
//     restaurant?.address?.fullAddress ||
//     restaurant?.fullAddress ||
//     (
//       typeof restaurant?.address === "string"
//         ? restaurant.address
//         : ""
//     ) ||
//     audit.restaurantAddress ||
//     "";

//   const restaurantEmail =
//     restaurant?.email ||
//     audit.restaurantEmail ||
//     "";

//   const restaurantPhone =
//     restaurant?.phone ||
//     audit.restaurantPhone ||
//     "";

//   const auditorName =
//     audit.auditorName ||
//     audit.auditor?.fullName ||
//     audit.auditor?.name ||
//     "Assigned auditor";

//   const scheduledDate = dateText(
//     audit.scheduledDate
//   );

//   const submittedDate = dateText(
//     audit.submittedAt ||
//     audit.completedAt ||
//     new Date()
//   );

//   const allResponses = Array.isArray(responses)
//     ? responses
//     : [];

//   const allEvidence = Array.isArray(evidence)
//     ? evidence
//     : [];

//   const failResponses = allResponses.filter(
//     (item) => resultLabel(item) === "FAIL"
//   );

//   const passResponses = allResponses.filter(
//     (item) => resultLabel(item) === "PASS"
//   );

//   const naResponses = allResponses.filter(
//     (item) => resultLabel(item) === "N/A"
//   );

//   const answeredCount = allResponses.filter(
//     (item) =>
//       answerText(item) !== "Not answered"
//   ).length;

//   const totalQuestions = numberValue(
//     audit.totalQuestions,
//     allResponses.length
//   );

//   const passedCount = numberValue(
//     audit.passedQuestions,
//     passResponses.length
//   );

//   const failedCount = numberValue(
//     audit.failedQuestions,
//     failResponses.length
//   );

//   const notApplicableCount = numberValue(
//     audit.notApplicableQuestions,
//     naResponses.length
//   );

//   const totalScore = numberValue(
//     audit.totalScore,
//     allResponses.reduce(
//       (sum, item) =>
//         sum + numberValue(item.score),
//       0
//     )
//   );

//   const maximumScore = numberValue(
//     audit.maximumScore,
//     allResponses.reduce(
//       (sum, item) =>
//         sum + numberValue(item.maxScore),
//       0
//     )
//   );

//   const percentage = numberValue(
//     audit.percentage,
//     maximumScore > 0
//       ? Math.round(
//           (totalScore / maximumScore) * 100
//         )
//       : 0
//   );

//   const outcome = String(
//     audit.result ||
//     (failedCount > 0 ? "needs_review" : "passed")
//   )
//     .replaceAll("_", " ")
//     .toUpperCase();

//   // ----------------------------------------------------------
//   // PAGE 1: EXECUTIVE SUMMARY
//   // ----------------------------------------------------------

//   let { page, y } = addPage(
//     pdfDoc,
//     fonts,
//     reportId,
//     "EXECUTIVE SUMMARY"
//   );

//   page.drawRectangle({
//     x: PAGE.margin,
//     y: y - 75,
//     width: PAGE.width - PAGE.margin * 2,
//     height: 67,
//     color: COLORS.pale,
//     borderColor: COLORS.line,
//     borderWidth: 0.7,
//   });

//   page.drawText(restaurantName, {
//     x: PAGE.margin + 12,
//     y: y - 29,
//     size: 16,
//     font: fonts.bold,
//     color: COLORS.dark,
//   });

//   drawText(
//     page,
//     restaurantAddress,
//     PAGE.margin + 12,
//     y - 45,
//     fonts.regular,
//     8,
//     COLORS.muted,
//     330
//   );

//   const outcomeColor =
//     failedCount > 0
//       ? COLORS.red
//       : COLORS.green;

//   page.drawRectangle({
//     x: PAGE.width - PAGE.margin - 110,
//     y: y - 47,
//     width: 98,
//     height: 28,
//     color:
//       failedCount > 0
//         ? COLORS.paleRed
//         : COLORS.lightGreen,
//   });

//   page.drawText(outcome.slice(0, 19), {
//     x: PAGE.width - PAGE.margin - 104,
//     y: y - 36,
//     size: 8,
//     font: fonts.bold,
//     color: outcomeColor,
//   });

//   y -= 94;

//   // Audit details
//   y = drawSectionTitle(
//     page,
//     "AUDIT DETAILS",
//     PAGE.margin,
//     y,
//     fonts
//   );

//   const col2 = PAGE.margin + 260;

//   drawLabelValue(
//     page,
//     "Audit number",
//     audit.auditNumber || auditId,
//     PAGE.margin + 8,
//     y - 3,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Audit type",
//     audit.auditType || audit.type,
//     col2,
//     y - 3,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Auditor",
//     auditorName,
//     PAGE.margin + 8,
//     y - 42,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Audit status",
//     audit.status,
//     col2,
//     y - 42,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Scheduled",
//     scheduledDate,
//     PAGE.margin + 8,
//     y - 81,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Submitted",
//     submittedDate,
//     col2,
//     y - 81,
//     fonts,
//     235
//   );

//   y -= 127;

//   // Restaurant contact
//   y = drawSectionTitle(
//     page,
//     "RESTAURANT CONTACT",
//     PAGE.margin,
//     y,
//     fonts
//   );

//   drawLabelValue(
//     page,
//     "Email",
//     restaurantEmail,
//     PAGE.margin + 8,
//     y - 3,
//     fonts,
//     235
//   );

//   drawLabelValue(
//     page,
//     "Phone",
//     restaurantPhone,
//     col2,
//     y - 3,
//     fonts,
//     235
//   );

//   y -= 44;

//   // Results overview
//   y = drawSectionTitle(
//     page,
//     "RESULTS AT A GLANCE",
//     PAGE.margin,
//     y,
//     fonts
//   );

//   const stats = [
//     ["Questions", totalQuestions],
//     ["Passed", passedCount],
//     ["Failed", failedCount],
//     ["Not applicable", notApplicableCount],
//   ];

//   const statGap = 8;

//   const statWidth =
//     (
//       PAGE.width -
//       PAGE.margin * 2 -
//       statGap * 3
//     ) / 4;

//   stats.forEach(([label, value], index) => {
//     const x =
//       PAGE.margin +
//       index * (statWidth + statGap);

//     page.drawRectangle({
//       x,
//       y: y - 48,
//       width: statWidth,
//       height: 43,
//       color:
//         index === 2 && Number(value) > 0
//           ? COLORS.paleRed
//           : COLORS.pale,
//       borderColor: COLORS.line,
//       borderWidth: 0.5,
//     });

//     page.drawText(String(value), {
//       x: x + 9,
//       y: y - 25,
//       size: 16,
//       font: fonts.bold,
//       color:
//         index === 2 && Number(value) > 0
//           ? COLORS.red
//           : COLORS.dark,
//     });

//     page.drawText(label, {
//       x: x + 9,
//       y: y - 39,
//       size: 7,
//       font: fonts.regular,
//       color: COLORS.muted,
//     });
//   });

//   y -= 66;

//   // Overall score
//   page.drawRectangle({
//     x: PAGE.margin,
//     y: y - 55,
//     width: PAGE.width - PAGE.margin * 2,
//     height: 50,
//     color: COLORS.lightGreen,
//   });

//   page.drawText("OVERALL SCORE", {
//     x: PAGE.margin + 12,
//     y: y - 22,
//     size: 8,
//     font: fonts.bold,
//     color: COLORS.dark,
//   });

//   page.drawText(`${Math.round(percentage)}%`, {
//     x: PAGE.margin + 12,
//     y: y - 44,
//     size: 20,
//     font: fonts.bold,
//     color: COLORS.green,
//   });

//   page.drawText(
//     `Score: ${totalScore} / ${maximumScore}`,
//     {
//       x: PAGE.margin + 130,
//       y: y - 32,
//       size: 10,
//       font: fonts.regular,
//       color: COLORS.text,
//     }
//   );

//   page.drawText(
//     `Responses recorded: ${answeredCount} of ${allResponses.length}`,
//     {
//       x: PAGE.margin + 300,
//       y: y - 32,
//       size: 8,
//       font: fonts.regular,
//       color: COLORS.muted,
//     }
//   );

//     // ----------------------------------------------------------
//   // PAGE 2+: DETAILED QUESTION RESPONSES
//   // ----------------------------------------------------------

//   let detailPage = null;
//   let detailY = 0;

//   const ensureDetailSpace = (required = 110) => {
//     if (
//       !detailPage ||
//       detailY < PAGE.margin + required
//     ) {
//       const created = addPage(
//         pdfDoc,
//         fonts,
//         reportId,
//         "DETAILED QUESTION RESPONSES"
//       );

//       detailPage = created.page;
//       detailY = created.y;

//       detailY = drawSectionTitle(
//         detailPage,
//         "QUESTION-BY-QUESTION RESULTS",
//         PAGE.margin,
//         detailY,
//         fonts
//       );
//     }
//   };

//   for (
//     let index = 0;
//     index < allResponses.length;
//     index += 1
//   ) {
//     const response = allResponses[index];

//     const question = responseQuestion(response);
//     const category = responseCategory(response);
//     const answer = answerText(response);
//     const result = resultLabel(response);

//     const comment =
//       response?.comment ||
//       response?.notes ||
//       "";

//     const score =
//       response?.score === undefined ||
//       response?.score === null
//         ? "—"
//         : `${numberValue(response.score)} / ${numberValue(response.maxScore)}`;

//     ensureDetailSpace(110);

//     const cardHeight = comment ? 100 : 82;
//     const cardTop = detailY;

//     const resultColor =
//       result === "FAIL"
//         ? COLORS.red
//         : result === "PASS"
//           ? COLORS.green
//           : COLORS.muted;

//     detailPage.drawRectangle({
//       x: PAGE.margin,
//       y: cardTop - cardHeight,
//       width: PAGE.width - PAGE.margin * 2,
//       height: cardHeight - 5,
//       color:
//         result === "FAIL"
//           ? COLORS.paleRed
//           : COLORS.white,
//       borderColor: COLORS.line,
//       borderWidth: 0.6,
//     });

//     detailPage.drawText(
//       `${index + 1}. ${category}`,
//       {
//         x: PAGE.margin + 9,
//         y: cardTop - 17,
//         size: 7,
//         font: fonts.bold,
//         color: COLORS.green,
//       }
//     );

//     const resultWidth =
//       fonts.bold.widthOfTextAtSize(result, 7);

//     detailPage.drawText(result, {
//       x:
//         PAGE.width -
//         PAGE.margin -
//         resultWidth -
//         10,
//       y: cardTop - 17,
//       size: 7,
//       font: fonts.bold,
//       color: resultColor,
//     });

//     let questionY = drawText(
//       detailPage,
//       question,
//       PAGE.margin + 9,
//       cardTop - 33,
//       fonts.bold,
//       8.5,
//       COLORS.text,
//       PAGE.width - PAGE.margin * 2 - 20
//     );

//     questionY -= 3;

//     questionY = drawText(
//       detailPage,
//       `Answer: ${answer}`,
//       PAGE.margin + 9,
//       questionY,
//       fonts.regular,
//       7.5,
//       COLORS.text,
//       PAGE.width - PAGE.margin * 2 - 20
//     );

//     if (comment) {
//       drawText(
//         detailPage,
//         `Comment: ${comment}`,
//         PAGE.margin + 9,
//         questionY - 3,
//         fonts.regular,
//         7,
//         COLORS.muted,
//         PAGE.width - PAGE.margin * 2 - 20
//       );
//     }

//     detailPage.drawText(
//       `Score: ${score}`,
//       {
//         x: PAGE.margin + 9,
//         y: cardTop - cardHeight + 9,
//         size: 7,
//         font: fonts.regular,
//         color: COLORS.muted,
//       }
//     );

//     detailY = cardTop - cardHeight - 8;
//   }

//   // ----------------------------------------------------------
//   // FINDINGS AND RECOMMENDATIONS
//   // ----------------------------------------------------------

//   const actualFindings =
//     Array.isArray(findings) && findings.length
//       ? findings
//       : failResponses.map((response, index) => ({
//           findingNumber: index + 1,
//           title: responseQuestion(response),
//           categoryName: responseCategory(response),
//           description: response.comment || "",
//           severity: "medium",
//           status: "open",
//         }));

//   if (actualFindings.length) {
//     let findingsPage = null;
//     let findingsY = 0;

//     const ensureFindingSpace = (required = 100) => {
//       if (
//         !findingsPage ||
//         findingsY < PAGE.margin + required
//       ) {
//         const created = addPage(
//           pdfDoc,
//           fonts,
//           reportId,
//           "FINDINGS AND RECOMMENDATIONS"
//         );

//         findingsPage = created.page;
//         findingsY = created.y;

//         findingsY = drawSectionTitle(
//           findingsPage,
//           "OBSERVATIONS REQUIRING ATTENTION",
//           PAGE.margin,
//           findingsY,
//           fonts
//         );
//       }
//     };

//     for (
//       let index = 0;
//       index < actualFindings.length;
//       index += 1
//     ) {
//       const finding = actualFindings[index];

//       ensureFindingSpace(100);

//       const title =
//         finding.title ||
//         finding.questionText ||
//         finding.question ||
//         `Finding ${index + 1}`;

//       const description =
//         finding.description ||
//         finding.comment ||
//         finding.recommendation ||
//         "No additional description was provided.";

//       const severity = asText(
//         finding.severity,
//         "Medium"
//       ).toUpperCase();

//       const height = 82;

//       findingsPage.drawRectangle({
//         x: PAGE.margin,
//         y: findingsY - height,
//         width: PAGE.width - PAGE.margin * 2,
//         height: height - 5,
//         color: COLORS.paleRed,
//         borderColor: COLORS.line,
//         borderWidth: 0.5,
//       });

//       findingsPage.drawText(
//         `Finding ${finding.findingNumber || index + 1}: ${asText(
//           finding.categoryName || finding.category,
//           "General"
//         )}`,
//         {
//           x: PAGE.margin + 9,
//           y: findingsY - 17,
//           size: 8,
//           font: fonts.bold,
//           color: COLORS.red,
//         }
//       );

//       const severityWidth =
//         fonts.bold.widthOfTextAtSize(severity, 6.5);

//       findingsPage.drawText(severity, {
//         x:
//           PAGE.width -
//           PAGE.margin -
//           severityWidth -
//           10,
//         y: findingsY - 17,
//         size: 6.5,
//         font: fonts.bold,
//         color: COLORS.red,
//       });

//       const titleY = drawText(
//         findingsPage,
//         title,
//         PAGE.margin + 9,
//         findingsY - 32,
//         fonts.bold,
//         8,
//         COLORS.text,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       drawText(
//         findingsPage,
//         description,
//         PAGE.margin + 9,
//         titleY - 3,
//         fonts.regular,
//         7,
//         COLORS.text,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       findingsY -= height + 7;
//     }
//   }

//   // ----------------------------------------------------------
//   // CORRECTIVE ACTION TRACKER
//   // ----------------------------------------------------------

//   if (
//     Array.isArray(correctiveActions) &&
//     correctiveActions.length
//   ) {
//     let actionPage = null;
//     let actionY = 0;

//     const ensureActionSpace = () => {
//       if (
//         !actionPage ||
//         actionY < PAGE.margin + 80
//       ) {
//         const created = addPage(
//           pdfDoc,
//           fonts,
//           reportId,
//           "CORRECTIVE ACTION TRACKER"
//         );

//         actionPage = created.page;
//         actionY = created.y;

//         actionY = drawSectionTitle(
//           actionPage,
//           "CORRECTIVE ACTIONS",
//           PAGE.margin,
//           actionY,
//           fonts
//         );
//       }
//     };

//     correctiveActions.forEach((action, index) => {
//       ensureActionSpace();

//       const height = 58;

//       actionPage.drawRectangle({
//         x: PAGE.margin,
//         y: actionY - height,
//         width: PAGE.width - PAGE.margin * 2,
//         height: height - 5,
//         color: COLORS.pale,
//         borderColor: COLORS.line,
//         borderWidth: 0.5,
//       });

//       drawText(
//         actionPage,
//         `${index + 1}. ${
//           action.title ||
//           action.description ||
//           "Corrective action"
//         }`,
//         PAGE.margin + 9,
//         actionY - 17,
//         fonts.bold,
//         8,
//         COLORS.text,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       drawText(
//         actionPage,
//         `Status: ${asText(action.status, "Open")}   •   Due: ${dateText(action.dueDate)}`,
//         PAGE.margin + 9,
//         actionY - 34,
//         fonts.regular,
//         7,
//         COLORS.muted,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       actionY -= height + 7;
//     });
//   }
//     // ----------------------------------------------------------
//   // EVIDENCE REGISTER
//   // ----------------------------------------------------------

//   if (allEvidence.length) {
//     let evidencePage = null;
//     let evidenceY = 0;

//     const ensureEvidenceSpace = (required = 65) => {
//       if (
//         !evidencePage ||
//         evidenceY < PAGE.margin + required
//       ) {
//         const created = addPage(
//           pdfDoc,
//           fonts,
//           reportId,
//           "EVIDENCE REGISTER"
//         );

//         evidencePage = created.page;
//         evidenceY = created.y;

//         evidenceY = drawSectionTitle(
//           evidencePage,
//           "EVIDENCE SUBMITTED",
//           PAGE.margin,
//           evidenceY,
//           fonts
//         );
//       }
//     };

//     for (
//       let index = 0;
//       index < allEvidence.length;
//       index += 1
//     ) {
//       const item = allEvidence[index];

//       ensureEvidenceSpace(65);

//       const label =
//         item.title ||
//         item.originalName ||
//         item.fileName ||
//         item.evidenceNumber ||
//         `Evidence ${index + 1}`;

//       const url =
//         item.fileUrl ||
//         item.url ||
//         "";

//       evidencePage.drawRectangle({
//         x: PAGE.margin,
//         y: evidenceY - 42,
//         width: PAGE.width - PAGE.margin * 2,
//         height: 37,
//         color: COLORS.pale,
//         borderColor: COLORS.line,
//         borderWidth: 0.5,
//       });

//       drawText(
//         evidencePage,
//         `${index + 1}. ${label}`,
//         PAGE.margin + 9,
//         evidenceY - 16,
//         fonts.bold,
//         7.5,
//         COLORS.text,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       drawText(
//         evidencePage,
//         `Type: ${asText(item.type, "file")} • Status: ${asText(item.status, "uploaded")}`,
//         PAGE.margin + 9,
//         evidenceY - 29,
//         fonts.regular,
//         6.5,
//         COLORS.muted,
//         PAGE.width - PAGE.margin * 2 - 20
//       );

//       if (url) {
//         const shownUrl =
//           String(url).length > 70
//             ? `${String(url).slice(0, 67)}...`
//             : String(url);

//         drawText(
//           evidencePage,
//           shownUrl,
//           PAGE.margin + 355,
//           evidenceY - 20,
//           fonts.regular,
//           5.5,
//           COLORS.muted,
//           145
//         );
//       }

//       evidenceY -= 49;

//       // Embed local JPG/PNG files when available.
//       // Remote URLs are listed but are not downloaded here.
//       const image = await embedEvidenceImage(
//         pdfDoc,
//         item
//       );

//       if (image) {
//         ensureEvidenceSpace(120);

//         const maxWidth = 160;
//         const maxHeight = 105;

//         const dimensions = image.scale(
//           Math.min(
//             maxWidth / image.width,
//             maxHeight / image.height
//           )
//         );

//         evidencePage.drawImage(image, {
//           x: PAGE.margin + 9,
//           y: evidenceY - dimensions.height,
//           width: dimensions.width,
//           height: dimensions.height,
//         });

//         evidenceY -= dimensions.height + 12;
//       }
//     }
//   }

//   // ----------------------------------------------------------
//   // PAGE NUMBERS
//   // ----------------------------------------------------------

//   const pages = pdfDoc.getPages();

//   pages.forEach((currentPage, index) => {
//     drawFooter(
//       currentPage,
//       fonts,
//       index + 1,
//       pages.length
//     );
//   });

//   // ----------------------------------------------------------
//   // SAVE PDF FILE
//   // ----------------------------------------------------------

//   const bytes = await pdfDoc.save();

//   await fs.writeFile(filePath, bytes);

//   const normalizedPublicBase = String(
//     publicBaseUrl || ""
//   ).replace(/\/+$/, "");

//   const fileUrl = normalizedPublicBase
//     ? `${normalizedPublicBase}/uploads/reports/${encodeURIComponent(fileName)}`
//     : `/uploads/reports/${encodeURIComponent(fileName)}`;

//   return {
//     fileName,
//     filePath,
//     fileUrl,
//     mimeType: "application/pdf",
//     size: bytes.length,
//     reportNumber: reportId,
//     pageCount: pages.length,
//     generatedAt: new Date(),
//   };
// };

// // ------------------------------------------------------------
// // EXPORTS
// // ------------------------------------------------------------

// export const generatePdfReport = generateAuditPdf;

// export default {
//   generateAuditPdf,
//   generatePdfReport,
// };