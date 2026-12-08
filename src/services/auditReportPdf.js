// backend/src/services/auditReportPdf.js
//
// BIZZCHECK audit report PDF.
//
// Built on demand from the saved audit, so every completed audit (old or
// new) always downloads in the current design.
//
//   Page 1   Title, site & visit information, recognition photo & comment,
//            visit rating per category, scoring matrix, score summary,
//            history of visits, auditor summary
//   Findings One card per failed question, grouped by category, with the
//            repeat/occurrence status, level, clause, auditor comment and
//            evidence photos
//   Actions  Corrective action plan (action, responsible, deadline, completed)
//   Checklist Every question with answer, result, score, comment and photos
//   Closure  Totals, final rating, follow-up, final comment, audit timeline
//            and invoice details
//
// A faint diagonal "BIZZCHECK" watermark sits behind every page.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

import Audit from "../models/Audit.js";
import AuditEvidence from "../models/AuditEvidence.js";
import AuditQuestion from "../models/AuditQuestion.js";
import AuditResponse from "../models/AuditResponse.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_PATH = path.resolve(__dirname, "../assets/logo.png");
const UPLOAD_ROOTS = [...new Set([path.resolve(process.cwd(), "uploads"), path.resolve(__dirname, "../../uploads")])];

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
/* ------------------------------------------------------------------ */

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 26; // page margin
const W = PAGE_W - M * 2;
const TOP = 30;
const BOTTOM = PAGE_H - 40;

const C = {
  page: "#F4F4F1",
  card: "#FFFFFF",
  border: "#E3E5E1",
  ink: "#1F2328",
  text: "#3A3F45",
  muted: "#6B7178",
  faint: "#9AA0A6",
  brand: "#023F31",
  brand2: "#06863B",
  lime: "#65B900",
  green: "#2E7D32",
  greenSoft: "#E6F4E7",
  amber: "#D9822B",
  amberSoft: "#FFF3E2",
  orange: "#E2643A",
  red: "#B3261E",
  redSoft: "#FDE3E3",
  grey: "#8A9097",
  greySoft: "#EEF0F2",
};

const RATING = {
  AS: { code: "AS", label: "At Standard", color: C.green, soft: C.greenSoft },
  MA: { code: "MA", label: "Marginal", color: C.amber, soft: C.amberSoft },
  UN: { code: "UN", label: "Underperforming", color: C.red, soft: C.redSoft },
  NA: { code: "NA", label: "Not rated", color: C.grey, soft: C.greySoft },
};

// Deviation thresholds per category (counts of failed questions by level).
const MATRIX = {
  UN: { L3: 1, L2: 3, L1: 10 },
  MA: { L3: null, L2: 2, L1: 6 },
};

// Compliance floor: a low score caps the rating even with few deviations.
const PERCENT_RULE = { AS: 85, MA: 70 };
const ratingFromPercent = (pct) => (pct >= PERCENT_RULE.AS ? "AS" : pct >= PERCENT_RULE.MA ? "MA" : "UN");

const LEVEL_COLOR = { L1: C.amber, L2: C.orange, L3: C.red };
const LEVEL_NAME = { L1: "L1 / Minor", L2: "L2 / Major", L3: "L3 / Critical" };

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

// Standard PDF fonts only cover Latin-1; replace anything else.
const safe = (value) =>
  String(value ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/₹/g, "Rs.")
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ]/g, "");

const txt = (value, fallback = "-") => {
  const s = safe(value).trim();
  return s ? s : fallback;
};

const nameOf = (user) =>
  user?.fullName || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.name || user?.email || "";

const fmtDate = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return txt(value);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const fmtTime = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
};
const fmtDuration = (from, to) => {
  if (!from || !to) return "-";
  const ms = new Date(to) - new Date(from);
  if (!(ms > 0)) return "-";
  const mins = Math.round(ms / 60000);
  const days = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  return [days ? `${days} d` : "", h ? `${h} h` : "", `${m} m`].filter(Boolean).join(" ");
};

const levelOf = (q) => {
  const raw = String(q?.level || q?.metadata?.sourceLevel || "").toUpperCase();
  if (["L1", "L2", "L3"].includes(raw)) return raw;
  const weight = Number(q?.weight || 1);
  return weight >= 3 ? "L3" : weight >= 2 ? "L2" : "L1";
};

const resultOf = (response, snap) => {
  if (["pass", "fail", "not_applicable"].includes(response?.result)) return response.result;
  if (snap?.status === "passed") return "pass";
  if (snap?.status === "failed") return "fail";
  if (snap?.status === "not_applicable") return "not_applicable";
  return "pending";
};

const answerOf = (response, snap) => {
  const raw = response?.answer ?? snap?.answer;
  if (raw === undefined || raw === null || raw === "") return "-";
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (Array.isArray(raw)) return raw.map(safe).join(", ");
  if (typeof raw === "object") return safe(JSON.stringify(raw));
  const s = String(raw);
  if (/^(yes|no)$/i.test(s)) return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (/^(na|n\/a|not_applicable)$/i.test(s)) return "N/A";
  return safe(s);
};

const ratingFromCounts = (counts, pct = null) => {
  const hit = (rule) =>
    (rule.L3 != null && counts.L3 >= rule.L3) || (rule.L2 != null && counts.L2 >= rule.L2) || (rule.L1 != null && counts.L1 >= rule.L1);
  const byPct = pct == null ? "AS" : ratingFromPercent(pct);
  if (hit(MATRIX.UN) || byPct === "UN") return RATING.UN;
  if (hit(MATRIX.MA) || byPct === "MA") return RATING.MA;
  return RATING.AS;
};
const worstRating = (list) =>
  list.find((r) => r === RATING.UN) || list.find((r) => r === RATING.MA) || (list.length ? RATING.AS : RATING.NA);

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

const imageKind = (buf) => {
  if (!buf || buf.length < 8) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  return "unsupported";
};

// Resolve an evidence file inside the uploads folder, even if the stored
// absolute path points to an older project location.
const localCandidates = (value) => {
  const text = String(value || "").split("?")[0];
  if (!text) return [];
  const parts = decodeURIComponent(text).split(/[\\/]+/);
  const idx = parts.map((p) => p.toLowerCase()).lastIndexOf("uploads");
  const rel = idx >= 0 ? parts.slice(idx + 1) : /^https?:/i.test(text) ? [] : parts.filter(Boolean);
  if (!rel.length) return [];
  return UPLOAD_ROOTS.map((root) => path.resolve(root, ...rel)).filter((full) =>
    UPLOAD_ROOTS.some((root) => full.startsWith(root + path.sep))
  );
};

const loadEvidenceImage = async (ev) => {
  const sources = [ev.storagePath, ev.fileUrl, ev.fileName ? `uploads/audit-evidence/${ev.audit}/${ev.fileName}` : ""];
  for (const source of sources) {
    for (const full of localCandidates(source)) {
      try {
        if (fs.existsSync(full)) {
          const buf = fs.readFileSync(full);
          if (buf.length && buf.length < 15 * 1024 * 1024) return { buf, kind: imageKind(buf) };
        }
      } catch {
        /* next */
      }
    }
  }
  if (/^https?:\/\//i.test(ev.fileUrl || "")) {
    try {
      const res = await fetch(ev.fileUrl, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        return { buf, kind: imageKind(buf) };
      }
    } catch {
      /* missing */
    }
  }
  return { buf: null, kind: null };
};

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

const loadReportData = async (auditOrId) => {
  const audit = auditOrId?._id ? auditOrId : await Audit.findById(auditOrId).lean();
  if (!audit) throw new Error("Audit not found.");

  const [restaurant, auditor, reviewer, responses, evidence] = await Promise.all([
    audit.restaurant ? Restaurant.findById(audit.restaurant).lean() : null,
    audit.auditor ? User.findById(audit.auditor).select("firstName lastName name email auditorId").lean() : null,
    audit.reviewedBy ? User.findById(audit.reviewedBy).select("firstName lastName name email").lean() : null,
    AuditResponse.find({ audit: audit._id }).lean(),
    AuditEvidence.find({ audit: audit._id, status: { $nin: ["deleted", "rejected"] } }).sort({ createdAt: 1 }).lean(),
  ]);

  const snapshot = Array.isArray(audit.questions) ? audit.questions : [];
  const questionIds = snapshot.map((q) => q.questionId).filter(Boolean);
  const masters = questionIds.length
    ? await AuditQuestion.find({ _id: { $in: questionIds } })
        .select("referenceStandard weight level metadata section categoryName questionNumber")
        .lean()
    : [];
  const masterById = new Map(masters.map((q) => [String(q._id), q]));
  const responseByQ = new Map(responses.map((r) => [String(r.question || ""), r]));

  const evidenceByQ = new Map();
  for (const ev of evidence) {
    const key = String(ev.question || "");
    if (!evidenceByQ.has(key)) evidenceByQ.set(key, []);
    evidenceByQ.get(key).push(ev);
  }

  const baseRows = snapshot.length
    ? snapshot.map((snap, i) => ({ snap, key: String(snap.questionId || snap._id || ""), i }))
    : responses.map((r, i) => ({ snap: r.questionSnapshot || {}, key: String(r.question || ""), i, response: r }));

  const rows = baseRows.map(({ snap, key, i, response }) => {
    const res = response || responseByQ.get(key);
    const master = masterById.get(key) || {};
    const q = { ...master, ...snap };
    return {
      index: i + 1,
      key,
      number: txt(snap.questionNumber || master.questionNumber || res?.questionNumber, ""),
      clause: txt(snap.criterionCode || master.metadata?.criterionCode, ""),
      reference: txt(master.referenceStandard, ""),
      category: txt(snap.category || res?.categoryName || master.categoryName, "General"),
      section: txt(snap.section || res?.section || master.section, ""),
      question: txt(snap.question || res?.questionText, "Checklist item"),
      level: levelOf(q),
      answer: answerOf(res, snap),
      result: resultOf(res, snap),
      score: Number(res?.score ?? snap.score ?? 0),
      maxScore: Number(res?.maxScore ?? snap.maxScore ?? 0),
      comment: txt(res?.comment || snap.comment, ""),
      evidence: evidenceByQ.get(key) || [],
    };
  });

  // Every earlier visit to the same business (complete visit history; the
  // last 4 are also used to flag repeat findings).
  const previous = audit.restaurant
    ? await Audit.find({
        restaurant: audit.restaurant,
        _id: { $ne: audit._id },
        status: { $in: ["submitted", "under_review", "approved", "completed"] },
        createdAt: { $lt: audit.createdAt || new Date() },
      })
        .sort({ completedAt: -1, submittedAt: -1, createdAt: -1 })
        .limit(100)
        .select(
          "auditNumber title completedAt submittedAt startedAt percentage auditorName totalQuestions passedQuestions failedQuestions notApplicableQuestions questions"
        )
        .lean()
    : [];

  return { audit, restaurant, auditor, reviewer, rows, evidence, previous };
};

const categoryStats = (rows) => {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.category)) {
      map.set(r.category, { name: r.category, rows: [], pass: 0, fail: 0, na: 0, L1: 0, L2: 0, L3: 0, score: 0, max: 0 });
    }
    const c = map.get(r.category);
    c.rows.push(r);
    if (r.result === "pass") c.pass += 1;
    if (r.result === "fail") {
      c.fail += 1;
      c[r.level] += 1;
    }
    if (r.result === "not_applicable") c.na += 1;
    else {
      c.score += r.score;
      c.max += r.maxScore;
    }
  }
  for (const c of map.values()) {
    c.percent = c.max > 0 ? (c.score / c.max) * 100 : 0;
    c.rating = c.pass + c.fail === 0 ? RATING.NA : ratingFromCounts(c, c.max > 0 ? c.percent : null);
  }
  return [...map.values()];
};

const ratingForSnapshot = (questions = []) => {
  const cats = new Map();
  for (const q of questions) {
    const name = q.category || "General";
    if (!cats.has(name)) cats.set(name, { L1: 0, L2: 0, L3: 0, answered: 0, score: 0, max: 0 });
    const c = cats.get(name);
    if (q.status === "passed" || q.status === "failed") {
      c.answered += 1;
      c.score += Number(q.score || 0);
      c.max += Number(q.maxScore || 0);
    }
    if (q.status === "failed") c[levelOf(q)] += 1;
  }
  const list = [...cats.values()].filter((c) => c.answered).map((c) => ratingFromCounts(c, c.max > 0 ? (c.score / c.max) * 100 : null));
  return { overall: worstRating(list), byCategory: cats };
};

/* ------------------------------------------------------------------ */
/* PDF builder                                                         */
/* ------------------------------------------------------------------ */

export const buildAuditReportPdf = async (auditOrId) => {
  const data = await loadReportData(auditOrId);
  const { audit, restaurant, auditor, reviewer, rows, previous } = data;

  // Pre-load every evidence image once.
  const images = new Map();
  await Promise.all(
    data.evidence
      .filter((ev) => ev.type === "image" || /^image\//i.test(ev.mimeType || ""))
      .map(async (ev) => images.set(String(ev._id), await loadEvidenceImage(ev)))
  );
  const isImageEv = (ev) => images.has(String(ev._id));

  // Photo of the manager on duty, taken by the auditor before submission.
  const managerPhotoPath = audit.metadata?.managerPhoto?.fileUrl || "";
  const managerImg = managerPhotoPath ? await loadEvidenceImage({ storagePath: managerPhotoPath }) : null;
  const MANAGER_KEY = "__manager_photo__";
  if (managerImg) images.set(MANAGER_KEY, managerImg);
  const imageCount = [...images.entries()].filter(([k, v]) => k !== MANAGER_KEY && v?.buf).length;

  const cats = categoryStats(rows);
  const failed = rows.filter((r) => r.result === "fail");
  const passed = rows.filter((r) => r.result === "pass");
  const naCount = rows.filter((r) => r.result === "not_applicable").length;
  const answered = rows.filter((r) => r.result !== "pending").length;
  const totalScore = rows.filter((r) => r.result !== "not_applicable").reduce((s, r) => s + r.score, 0);
  const maxScore = rows.filter((r) => r.result !== "not_applicable").reduce((s, r) => s + r.maxScore, 0);
  const percent = maxScore > 0 ? (totalScore / maxScore) * 100 : Number(audit.percentage || 0);
  const overall = worstRating(cats.filter((c) => c.rating !== RATING.NA).map((c) => c.rating));

  const businessName = txt(restaurant?.restaurantName || restaurant?.name || audit.restaurantName, "Business");
  const addressText = txt(
    restaurant?.address?.fullAddress ||
      restaurant?.restaurantAddress ||
      [restaurant?.address?.line1, restaurant?.address?.city, restaurant?.address?.state, restaurant?.address?.pincode]
        .filter(Boolean)
        .join(", ")
  );
  const typeText = txt(String(restaurant?.restaurantType || "").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()), "-");
  const personInCharge = txt(audit.metadata?.personInCharge || restaurant?.contactPerson?.name || restaurant?.ownerName);
  const auditorName = txt(nameOf(auditor) || audit.auditorName);
  const visitStart = audit.startedAt || audit.acceptedAt || audit.startDate;
  const visitEnd = audit.submittedAt || audit.completedAt;
  const reportTitle = txt(audit.categoryName || audit.title || "Audit Report");
  const titleCase = (v) => String(v || "").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  const contactPhone = txt(restaurant?.contactPerson?.phone || restaurant?.phone);
  const contactEmail = txt(restaurant?.contactPerson?.email || restaurant?.email);
  const fssai = txt(restaurant?.registrations?.fssai?.number || restaurant?.fssaiNumber || restaurant?.licenseNumber);
  const gst = txt(restaurant?.registrations?.gst?.number, "");
  const cityLine = txt([restaurant?.address?.city, restaurant?.address?.state, restaurant?.address?.pincode].filter(Boolean).join(", "), "");
  const auditTypeText = txt(titleCase(audit.auditType), "Standard");
  const assignedByText = txt(audit.createdByName, "");

  const autoSummary =
    `${businessName} was audited against ${rows.length} checklist point${rows.length === 1 ? "" : "s"}. ` +
    `${passed.length} passed, ${failed.length} did not meet the standard` +
    (naCount ? ` and ${naCount} ${naCount === 1 ? "was" : "were"} not applicable` : "") +
    `. Overall compliance is ${percent.toFixed(1)}% and the visit is rated ${overall.label}.` +
    (failed.length ? " The findings below list each deviation with its evidence." : " No deviations were recorded.");
  const auditorSummary = txt(audit.auditorNotes || audit.resultNotes, autoSummary);
  const recognition = txt(
    audit.metadata?.recognitionComment,
    passed.length ? `Thank you to the ${businessName} team. ${passed.length} of ${answered || rows.length} checkpoints met the standard during this visit.` : "-"
  );
  const recognitionPhoto = passed.flatMap((r) => r.evidence).find((ev) => images.get(String(ev._id))?.kind && images.get(String(ev._id)).kind !== "unsupported");

  // Repeat findings: how many of the previous visits failed the same question.
  const REPEAT_WINDOW = 4;
  const recent = previous.slice(0, REPEAT_WINDOW);
  const prevFails = (key) =>
    recent.filter((p) => (p.questions || []).some((q) => String(q.questionId || "") === key && q.status === "failed")).length;

  /* ---------- document ---------- */
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 0, bottom: 0, left: M, right: M },
    bufferPages: true,
    autoFirstPage: false,
    info: {
      Title: `BIZZCHECK Audit Report ${audit.auditNumber || ""}`.trim(),
      Author: "BIZZCHECK",
      Subject: `${reportTitle} - ${businessName}`,
    },
  });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", resolve);
    doc.on("error", reject);
  });

  const hasLogo = fs.existsSync(LOGO_PATH);
  let y = TOP;
  let pageNo = 0;

  const chrome = () => {
    pageNo += 1;
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(C.page);
    if (pageNo > 1) {
      // running header band
      doc.rect(0, 0, PAGE_W, 36).fill(C.brand);
      doc.rect(0, 36, PAGE_W, 2.5).fill(C.lime);
    }
    // Diagonal watermark behind the content.
    doc.save();
    doc.fillColor(C.brand).fillOpacity(0.045);
    doc.translate(PAGE_W / 2, PAGE_H / 2).rotate(-45);
    doc.font("Helvetica-Bold").fontSize(96);
    const ww = doc.widthOfString("BIZZCHECK");
    doc.text("BIZZCHECK", -ww / 2, -48, { lineBreak: false });
    doc.restore();
    doc.fillOpacity(1);
    if (pageNo > 1) {
      // slim running header
      if (hasLogo) {
        doc.roundedRect(M, 7, 22, 22, 4).fill("#FFFFFF");
        try {
          doc.image(LOGO_PATH, M + 2, 9, { fit: [18, 18] });
        } catch {
          /* ignore */
        }
      }
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#FFFFFF");
      doc.text(`${reportTitle}  |  ${businessName}`, M + 30, 14, { width: W - 160, lineBreak: false, height: 11, ellipsis: true });
      doc.font("Helvetica").fontSize(8).fillColor("#CFE7C0");
      doc.text(txt(audit.auditNumber, ""), M + W - 130, 14.5, { width: 130, align: "right", lineBreak: false });
    }
    y = pageNo > 1 ? 52 : TOP;
  };
  const newPage = () => {
    doc.addPage({ size: "A4", margins: { top: 0, bottom: 0, left: M, right: M } });
    chrome();
  };
  const ensure = (h) => {
    if (y + h > BOTTOM) newPage();
  };

  const font = (bold, size, color = C.text) => doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(size).fillColor(color);
  const heightOf = (s, bold, size, width, lineGap = 1.5) => {
    font(bold, size);
    return doc.heightOfString(safe(s) || " ", { width, lineGap });
  };
  const write = (s, x, yy, width, bold = false, size = 9, color = C.text, opts = {}) => {
    font(bold, size, color);
    doc.text(safe(s), x, yy, { width, lineGap: 1.5, ...opts });
    return doc.heightOfString(safe(s) || " ", { width, lineGap: 1.5, ...opts });
  };
  const card = (x, yy, w, h, fill = C.card, stroke = C.border) => {
    doc.save();
    doc.lineWidth(0.8).roundedRect(x, yy, w, h, 6).fillAndStroke(fill, stroke);
    doc.restore();
  };
  const pill = (x, yy, label, color, soft, size = 7.5) => {
    font(true, size);
    const w = doc.widthOfString(label) + 12;
    doc.roundedRect(x, yy, w, size + 7, (size + 7) / 2).fill(soft);
    font(true, size, color);
    doc.text(label, x + 6, yy + 3.6, { lineBreak: false });
    return w;
  };
  const badge = (cx, cy, r, rating) => {
    doc.circle(cx, cy, r).lineWidth(1).fillAndStroke(rating.soft, rating.color);
    font(true, r * 0.8, rating.color);
    const tw = doc.widthOfString(rating.code);
    doc.text(rating.code, cx - tw / 2, cy - r * 0.38, { lineBreak: false });
  };
  // Heading with a lime accent bar; returns its height.
  const heading = (label, x, yy, width, size = 12.5) => {
    doc.roundedRect(x, yy + 1, 3.5, size + 1, 1.5).fill(C.lime);
    write(label, x + 10, yy, width - 10, true, size, C.brand);
    return size + 9.5;
  };
  const sectionTitle = (label, extra = 24) => {
    ensure(26 + extra);
    y += heading(label, M, y, W);
  };
  const photo = (ev, x, yy, w, h, caption) => {
    card(x, yy, w, h, "#FFFFFF", C.border);
    const img = images.get(String(ev._id));
    if (img?.buf && (img.kind === "jpeg" || img.kind === "png")) {
      try {
        doc.image(img.buf, x + 3, yy + 3, { fit: [w - 6, h - 6], align: "center", valign: "center" });
      } catch {
        write("Photo could not be read", x + 6, yy + h / 2 - 5, w - 12, false, 7, C.faint, { align: "center" });
      }
    } else {
      doc.rect(x + 3, yy + 3, w - 6, h - 6).fill(C.greySoft);
      const why = img?.kind === "unsupported" ? "Photo format not supported in PDF - view it in the app" : "Photo file not found";
      write(why, x + 8, yy + h / 2 - 8, w - 16, false, 7, C.muted, { align: "center" });
    }
    if (caption) write(caption, x, yy + h + 3, w, false, 7, C.muted, { height: 18, ellipsis: true });
  };

  /* ================================================================ */
  /* PAGE 1 - SUMMARY                                                  */
  /* ================================================================ */
  newPage();

  // Cover band: logo, title, business, compliance ring
  {
    const bandH = 128;
    doc.rect(0, 0, PAGE_W, bandH).fill(C.brand);
    // soft decorative circles
    doc.save();
    doc.fillColor("#FFFFFF").fillOpacity(0.05);
    doc.circle(PAGE_W - 40, -10, 120).fill();
    doc.circle(PAGE_W - 150, bandH + 40, 70).fill();
    doc.restore();
    doc.fillOpacity(1);
    doc.rect(0, bandH, PAGE_W, 4).fill(C.lime);

    if (hasLogo) {
      doc.roundedRect(M, 24, 58, 58, 10).fill("#FFFFFF");
      try {
        doc.image(LOGO_PATH, M + 5, 29, { fit: [48, 48], align: "center", valign: "center" });
      } catch {
        /* ignore */
      }
    }
    const tx = M + (hasLogo ? 74 : 0);
    const tw = W - (tx - M) - 130;
    write("AUDIT REPORT", tx, 26, tw, true, 8, C.lime, { characterSpacing: 1.6 });
    write(reportTitle, tx, 39, tw, true, 18, "#FFFFFF", { height: 24, ellipsis: true });
    write(businessName, tx, 63, tw, true, 10.5, "#E5F3DA", { height: 14, ellipsis: true });
    write(`${txt(audit.auditNumber, "")}   |   ${typeText}${cityLine ? `   |   ${cityLine}` : ""}`, tx, 79, tw, false, 8, "#B9D6C5", { height: 11, ellipsis: true });
    const statusLabel = txt(titleCase(audit.status).toUpperCase(), "");
    const pw = pill(tx, 96, statusLabel, C.brand, "#D8F0C2", 7);
    write(`Issued ${fmtDate(audit.completedAt || audit.submittedAt || new Date())}`, tx + pw + 8, 99, 200, false, 7.5, "#B9D6C5");

    // compliance ring
    const cx = M + W - 52;
    const cy = 62;
    const r = 40;
    doc.circle(cx, cy, r).lineWidth(7).stroke("#1C5A4A");
    const frac = Math.max(0, Math.min(1, percent / 100));
    if (frac > 0) {
      const steps = Math.max(2, Math.round(80 * frac));
      const start = -Math.PI / 2;
      doc.moveTo(cx + r * Math.cos(start), cy + r * Math.sin(start));
      for (let i = 1; i <= steps; i += 1) {
        const a = start + (i / steps) * frac * Math.PI * 2;
        doc.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
      }
      doc.lineWidth(7).lineCap("round").stroke(overall === RATING.AS ? C.lime : overall.color);
      doc.lineCap("butt");
    }
    doc.lineWidth(1);
    write(`${percent.toFixed(0)}%`, cx - r, cy - 12, r * 2, true, 17, "#FFFFFF", { align: "center" });
    write("COMPLIANCE", cx - r, cy + 8, r * 2, true, 6, "#B9D6C5", { align: "center", characterSpacing: 0.8 });
    write(overall.label, cx - 60, cy + r + 8, 120, true, 8, overall === RATING.AS ? C.lime : "#FFFFFF", { align: "center" });
    y = bandH + 18;
  }

  // Key figures
  {
    const evidenceCount = data.evidence.length;
    const tiles = [
      ["Checklist points", String(rows.length), C.brand],
      ["Passed", String(passed.length), C.green],
      ["Failed", String(failed.length), failed.length ? C.red : C.brand],
      ["Not applicable", String(naCount), C.grey],
      ["Evidence files", String(evidenceCount), C.brand],
      ["Visit duration", fmtDuration(visitStart, visitEnd), C.brand],
    ];
    const gap = 8;
    const tw = (W - gap * (tiles.length - 1)) / tiles.length;
    tiles.forEach(([label, value, color], i) => {
      const x = M + i * (tw + gap);
      card(x, y, tw, 50);
      doc.roundedRect(x, y, 3, 50, 1.5).fill(color);
      write(label, x + 10, y + 9, tw - 16, false, 7.2, C.muted, { height: 10, ellipsis: true });
      write(value, x + 10, y + 23, tw - 16, true, value.length > 7 ? 10 : 15, C.ink, { height: 20, ellipsis: true });
    });
    y += 62;
  }

  // Site & visit information + manager on duty
  {
    y += heading("Site & Visit Information", M, y, W);
    const pad = 12;
    const col3W = 128;
    const colW = (W - pad * 2 - col3W - 24) / 2;
    const x1 = M + pad;
    const x2 = x1 + colW + 12;
    const x3 = M + W - pad - col3W;
    const col1 = [
      ["Business Name", businessName],
      ["Business ID", txt(restaurant?.restaurantNumber)],
      ["Business Type", typeText],
      ["Address", addressText + (cityLine && !addressText.includes(restaurant?.address?.city || "~") ? `, ${cityLine}` : "")],
      ["FSSAI Licence", fssai],
      ...(gst ? [["GST Number", gst]] : []),
      ["Contact", `${contactPhone}${contactEmail !== "-" ? `\n${contactEmail}` : ""}`],
    ];
    const col2 = [
      ["Audit Number", txt(audit.auditNumber)],
      ["Audit Type", auditTypeText],
      ["Auditor", auditorName],
      ...(assignedByText ? [["Assigned By", assignedByText]] : []),
      ["Scheduled Date", fmtDate(audit.scheduledDate || audit.startDate)],
      ["Visit Date & Time", `${fmtDate(visitStart)}  |  ${fmtTime(visitStart)} - ${fmtTime(visitEnd)}`],
      ["Submitted", `${fmtDate(audit.submittedAt)}  ${fmtTime(audit.submittedAt)}`],
    ];
    const colHeight = (items, w) => items.reduce((h, [l, v]) => h + heightOf(l, true, 7.5, w) + heightOf(v, false, 8.8, w) + 7, 0);
    const photoH = 132;
    const col3H = 14 + photoH + 8 + heightOf(personInCharge, true, 9, col3W) + 14;
    const h = Math.max(colHeight(col1, colW), colHeight(col2, colW), col3H) + pad * 2 - 4;
    ensure(h + 10);
    card(M, y, W, h);
    const drawCol = (items, x, w) => {
      let yy = y + pad;
      for (const [label, value] of items) {
        yy += write(label.toUpperCase(), x, yy, w, true, 6.8, C.muted, { characterSpacing: 0.4 }) + 1;
        yy += write(value, x, yy, w, false, 8.8, C.ink) + 7;
      }
    };
    drawCol(col1, x1, colW);
    drawCol(col2, x2, colW);
    // divider + manager on duty
    doc.moveTo(x3 - 12, y + pad).lineTo(x3 - 12, y + h - pad).lineWidth(0.5).stroke(C.border);
    let yy = y + pad;
    yy += write("MANAGER ON DUTY", x3, yy, col3W, true, 6.8, C.muted, { characterSpacing: 0.4 }) + 4;
    if (managerImg?.buf && (managerImg.kind === "jpeg" || managerImg.kind === "png")) {
      doc.save();
      doc.roundedRect(x3, yy, col3W, photoH, 6).clip();
      try {
        doc.image(managerImg.buf, x3, yy, { cover: [col3W, photoH], align: "center", valign: "center" });
      } catch {
        doc.rect(x3, yy, col3W, photoH).fill(C.greySoft);
      }
      doc.restore();
      doc.lineWidth(0.8).roundedRect(x3, yy, col3W, photoH, 6).stroke(C.border);
    } else {
      doc.roundedRect(x3, yy, col3W, photoH, 6).fill(C.greySoft);
      write(managerPhotoPath ? "Photo could not be loaded" : "No manager photo recorded for this audit", x3 + 10, yy + photoH / 2 - 10, col3W - 20, false, 7.5, C.muted, { align: "center" });
    }
    yy += photoH + 8;
    yy += write(personInCharge, x3, yy, col3W, true, 9, C.ink, { align: "center" });
    write("Manager / person in charge", x3, yy + 1, col3W, false, 7, C.muted, { align: "center" });
    y += h + 14;
  }

  // Recognition
  {
    const photoW = recognitionPhoto ? 120 : 0;
    const textW = W - 24 - (photoW ? photoW + 14 : 0);
    const h = Math.max(heightOf(recognition, false, 9, textW) + 34, photoW ? 104 : 0);
    ensure(h + 34);
    y += heading("Recognition", M, y, W);
    card(M, y, W, h, "#F6FBF0", "#D7EBC4");
    write("What the team did well", M + 12, y + 10, textW, true, 8.5, C.brand2);
    write(recognition, M + 12, y + 24, textW, false, 9, C.text);
    if (recognitionPhoto) photo(recognitionPhoto, M + W - 12 - photoW, y + 10, photoW, h - 20, "");
    y += h + 14;
  }

  // Visit rating
  sectionTitle("Visit Rating", 120);
  {
    const perRow = Math.min(3, Math.max(1, cats.length));
    const rowsOfCats = [];
    for (let i = 0; i < cats.length; i += perRow) rowsOfCats.push(cats.slice(i, i + perRow));
    const cellH = 92;
    const h = 40 + rowsOfCats.length * (cellH + 8) + 4;
    ensure(h + 10);
    card(M, y, W, h);
    // banner
    doc.save();
    doc.roundedRect(M, y, W, 34, 6).fill(overall.color);
    doc.rect(M, y + 20, W, 14).fill(overall.color);
    doc.restore();
    doc.circle(M + W / 2 - 62, y + 17, 10).lineWidth(1).stroke("#FFFFFF");
    font(true, 7.5, "#FFFFFF");
    doc.text(overall.code, M + W / 2 - 62 - doc.widthOfString(overall.code) / 2, y + 14, { lineBreak: false });
    write(overall.label, M + W / 2 - 46, y + 11, 220, true, 11.5, "#FFFFFF");
    write(`${percent.toFixed(1)}% compliance`, M + W - 160, y + 12.5, 148, false, 8.5, "#FFFFFF", { align: "right" });

    let yy = y + 42;
    const cellW = (W - 16 - (perRow - 1) * 8) / perRow;
    for (const group of rowsOfCats) {
      group.forEach((cat, i) => {
        const x = M + 8 + i * (cellW + 8);
        card(x, yy, cellW, cellH, "#FFFFFF", C.border);
        write(cat.name, x + 10, yy + 9, cellW - 20, true, 10, C.ink, { height: 13, ellipsis: true });
        const boxW = (cellW - 20 - 8) / 3;
        ["L1", "L2", "L3"].forEach((lv, j) => {
          const bx = x + 10 + j * (boxW + 4);
          write(lv, bx, yy + 27, boxW, false, 7.5, C.muted, { align: "center" });
          const n = cat[lv];
          doc.roundedRect(bx, yy + 38, boxW, 16, 3).fill(n > 0 ? LEVEL_COLOR[lv] : C.greySoft);
          write(String(n), bx, yy + 41.5, boxW, true, 9, n > 0 ? "#FFFFFF" : C.muted, { align: "center" });
        });
        doc.roundedRect(x + 10, yy + 62, cellW - 20, 22, 4).fill(cat.rating.soft);
        badge(x + 24, yy + 73, 7.5, cat.rating);
        write(`${cat.rating.label}  |  ${cat.percent.toFixed(0)}%`, x + 36, yy + 69, cellW - 50, false, 8, cat.rating.color);
      });
      yy += cellH + 8;
    }
    y += h + 14;
  }

  // Scoring matrix | score summary
  {
    const half = (W - 12) / 2;
    const matrixRows = [
      [RATING.UN, `>= ${MATRIX.UN.L3}`, `>= ${MATRIX.UN.L2}`, `>= ${MATRIX.UN.L1}`],
      [RATING.MA, "-", `>= ${MATRIX.MA.L2}`, `>= ${MATRIX.MA.L1}`],
      [RATING.AS, "0", `< ${MATRIX.MA.L2}`, `< ${MATRIX.MA.L1}`],
    ];
    const summary = [
      ["Checklist points", String(rows.length)],
      ["Answered", String(answered)],
      ["Passed", String(passed.length)],
      ["Failed (deviations)", String(failed.length)],
      ["Not applicable", String(naCount)],
      ["Score", `${totalScore} / ${maxScore}`],
      ["Compliance", `${percent.toFixed(1)}%`],
    ];
    const h = Math.max(22 + matrixRows.length * 18 + 34, 14 + summary.length * 16 + 8);
    ensure(h + 34);
    heading("Scoring Matrix", M, y, half);
    y += heading("Score Summary", M + half + 12, y, half);
    card(M, y, half, h);
    card(M + half + 12, y, half, h);

    let yy = y + 10;
    const cx = [M + 10, M + 110, M + 150, M + 195];
    ["Rating", "L3", "L2", "L1"].forEach((t, i) => write(t, cx[i], yy, 40, true, 8, C.ink));
    yy += 14;
    doc.moveTo(M + 8, yy).lineTo(M + half - 8, yy).lineWidth(0.5).stroke(C.border);
    yy += 4;
    for (const [rating, l3, l2, l1] of matrixRows) {
      write(rating.label, cx[0], yy, 98, false, 8, rating.color);
      write(l3, cx[1], yy, 40, false, 8, C.red);
      write(l2, cx[2], yy, 44, false, 8, C.orange);
      write(l1, cx[3], yy, 50, false, 8, C.amber);
      yy += 18;
    }
    write(`Counts are failed questions per category, by level. A category below ${PERCENT_RULE.AS}% compliance is at most Marginal, below ${PERCENT_RULE.MA}% Underperforming.`, M + 10, yy - 2, half - 20, false, 6.8, C.faint);

    const sx = M + half + 12;
    yy = y + 12;
    summary.forEach(([label, value], i) => {
      if (i) doc.moveTo(sx + 10, yy - 4).lineTo(sx + half - 10, yy - 4).lineWidth(0.4).stroke(C.greySoft);
      write(label, sx + 12, yy, half - 100, false, 8.5, C.text);
      write(value, sx + half - 92, yy, 80, true, 8.5, label === "Compliance" ? overall.color : C.ink, { align: "right" });
      yy += 16;
    });
    y += h + 14;
  }

  // Complete visit history: this visit and every earlier one, newest first.
  {
    const hist = [
      {
        current: true,
        number: audit.auditNumber,
        date: visitEnd || audit.updatedAt,
        auditor: auditorName,
        points: rows.length,
        passed: passed.length,
        failed: failed.length,
        pct: percent,
        rating: overall,
      },
      ...previous.map((p) => {
        const qs = Array.isArray(p.questions) ? p.questions : [];
        const pPassed = Number(p.passedQuestions ?? qs.filter((q) => q.status === "passed").length) || 0;
        const pFailed = Number(p.failedQuestions ?? qs.filter((q) => q.status === "failed").length) || 0;
        return {
          number: p.auditNumber,
          date: p.completedAt || p.submittedAt || p.startedAt,
          auditor: txt(p.auditorName, "-"),
          points: Number(p.totalQuestions || qs.length || 0),
          passed: pPassed,
          failed: pFailed,
          pct: Number(p.percentage || 0),
          rating: ratingForSnapshot(qs).overall,
        };
      }),
    ];
    const cols = [
      { label: "#", w: 18 },
      { label: "Audit", w: 100 },
      { label: "Visit date", w: 66 },
      { label: "Auditor", w: 80 },
      { label: "Passed", w: 40, align: "center" },
      { label: "Failed", w: 40, align: "center" },
      { label: "Score", w: 42, align: "center" },
      { label: "Change", w: 44, align: "center" },
    ];
    const ratingW = W - 24 - cols.reduce((sum, c) => sum + c.w, 0);
    const ROW = 24;
    const headerRow = () => {
      card(M, y, W, 24, C.brand, C.brand);
      let x = M + 12;
      for (const c of cols) {
        write(c.label, x, y + 8, c.w - 4, true, 7.5, "#FFFFFF", { align: c.align || "left" });
        x += c.w;
      }
      write("Rating", x + 6, y + 8, ratingW - 6, true, 7.5, "#FFFFFF");
      y += 28;
    };
    ensure(36 + 28 + ROW * Math.min(hist.length, 3));
    y += heading(`Visit History (${hist.length} visit${hist.length === 1 ? "" : "s"})`, M, y, W);
    headerRow();
    hist.forEach((v, i) => {
      if (y + ROW > BOTTOM) {
        newPage();
        headerRow();
      }
      card(M, y, W, ROW - 3, v.current ? "#F3FAEC" : C.card, v.current ? "#CFE7B8" : C.border);
      const prev = hist[i + 1];
      const delta = prev ? v.pct - prev.pct : null;
      const cells = [
        String(hist.length - i),
        txt(v.number, "-") + (v.current ? "  (this)" : ""),
        fmtDate(v.date),
        v.auditor,
        String(v.passed),
        String(v.failed),
        `${v.pct.toFixed(0)}%`,
        delta == null ? "-" : `${delta > 0 ? "+" : ""}${delta.toFixed(0)}%`,
      ];
      let x = M + 12;
      cells.forEach((value, j) => {
        const c = cols[j];
        const color = j === 5 && v.failed > 0 ? C.red : j === 7 && delta != null ? (delta > 0 ? C.green : delta < 0 ? C.red : C.muted) : C.ink;
        write(value, x, y + 7, c.w - 4, v.current || j === 6, 8, color, { align: c.align || "left", height: 10, ellipsis: true });
        x += c.w;
      });
      badge(x + 14, y + 10.5, 8, v.rating);
      write(v.rating.label, x + 26, y + 7, ratingW - 26, false, 7.5, v.rating.color, { height: 10, ellipsis: true });
      y += ROW;
    });
    if (hist.length === 1) {
      write("This is the first audit recorded for this business. Later visits (every 3 months) will be listed here.", M, y + 2, W, false, 7.5, C.muted);
      y += 14;
    }
    y += 10;
  }

  // Auditor summary
  {
    const h = heightOf(auditorSummary, false, 9, W - 24) + 36;
    ensure(h + 10);
    card(M, y, W, h);
    write("Auditor Summary", M + 12, y + 10, W - 24, true, 10, C.ink);
    write(auditorSummary, M + 12, y + 26, W - 24, false, 9, C.text);
    y += h + 14;
  }

  /* ================================================================ */
  /* FINDINGS                                                          */
  /* ================================================================ */
  const PHOTO_COLS = 2;
  const PHOTO_W = 112;
  const PHOTO_H = 100;
  const PHOTO_ROW = PHOTO_H + 24;
  const PHOTOS_PER_CARD = 6;

  const findingCard = (r, photos, part) => {
    const x = M;
    const inner = W - 24;
    const gridW = PHOTO_COLS * PHOTO_W + (PHOTO_COLS - 1) * 8;
    const leftW = photos.length ? inner - gridW - 14 : inner;
    const repeats = prevFails(r.key);
    const banner =
      part === 0
        ? repeats > 0
          ? `REPEAT FINDING - OCCURRED IN ${repeats} OF THE LAST ${recent.length} VISIT${recent.length === 1 ? "" : "S"}`
          : "FIRST OCCURRENCE"
        : "MORE EVIDENCE";
    const head = `${r.level} ${r.clause ? `(${r.clause}) ` : ""}${r.question}`;
    const cond = r.evidence.map((ev) => txt(ev.description || ev.remarks || ev.notes, "")).filter(Boolean).join("\n");
    let textH = 0;
    if (part === 0) {
      textH += heightOf(r.section || r.category, false, 8, inner - 26) + 2;
      textH += heightOf(head, true, 10.5, inner - 26) + 6;
      textH += heightOf(`Answer: ${r.answer}`, false, 8, inner - 26) + 4;
      textH += heightOf("General comment from auditor", false, 8, inner - 26);
      textH += heightOf(r.comment || "No comment recorded.", false, 8.5, inner - 26) + 8;
    } else {
      textH += heightOf(head, true, 9.5, inner - 26) + 6;
    }
    const leftText = part === 0 ? cond || (photos.length ? "Condition observed - see photos" : "No photos attached") : "";
    const leftH = leftText ? heightOf(leftText, false, 9.5, leftW) : 0;
    const gridH = photos.length ? Math.ceil(photos.length / PHOTO_COLS) * PHOTO_ROW : 0;
    const refH = part === 0 && r.reference ? 18 : 0;
    const h = 22 + 10 + textH + Math.max(leftH, gridH) + refH + 12;
    ensure(h + 10);

    card(x, y, W, h);
    // banner
    const bannerRepeat = part === 0 && repeats > 0;
    doc.save();
    doc.roundedRect(x, y, W, 20, 6).fill(bannerRepeat ? C.redSoft : C.greySoft);
    doc.rect(x, y + 10, W, 10).fill(bannerRepeat ? C.redSoft : C.greySoft);
    doc.restore();
    write(banner, x, y + 6, W, true, 7, bannerRepeat ? C.red : C.muted, { align: "center", characterSpacing: 0.4 });

    let yy = y + 30;
    const tx = x + 12 + 26;
    // level marker
    doc.roundedRect(x + 12, yy, 18, 18, 4).fill(LEVEL_COLOR[r.level] || C.amber);
    write(r.level, x + 12, yy + 5, 18, true, 7, "#FFFFFF", { align: "center" });
    if (part === 0) {
      yy += write(r.section || r.category, tx, yy, inner - 26, false, 8, C.ink) + 2;
      yy += write(head, tx, yy, inner - 26, true, 10.5, LEVEL_COLOR[r.level] || C.amber) + 6;
      yy += write(`Answer: ${r.answer}   |   Severity: ${LEVEL_NAME[r.level] || r.level}${r.number ? `   |   Ref: ${r.number}` : ""}`, tx, yy, inner - 26, false, 8, C.muted) + 4;
      yy += write("General comment from auditor", tx, yy, inner - 26, false, 8, C.muted);
      yy += write(r.comment || "No comment recorded.", tx, yy, inner - 26, false, 8.5, C.ink) + 8;
    } else {
      yy += write(head, tx, yy, inner - 26, true, 9.5, C.muted) + 6;
    }
    if (leftText) write(leftText, x + 12, yy, leftW, false, 9.5, LEVEL_COLOR[r.level] || C.amber);
    photos.forEach((ev, i) => {
      const col = i % PHOTO_COLS;
      const row = Math.floor(i / PHOTO_COLS);
      const px = x + W - 12 - gridW + col * (PHOTO_W + 8);
      const py = yy + row * PHOTO_ROW;
      photo(ev, px, py, PHOTO_W, PHOTO_H, txt(ev.description || ev.title || ev.originalFileName, "").slice(0, 60));
    });
    yy += Math.max(leftH, gridH);
    if (refH) {
      doc.moveTo(x + 12, yy + 2).lineTo(x + W - 12, yy + 2).lineWidth(0.5).stroke(C.border);
      write(`Clause / reference: ${r.reference}`, x + 12, yy + 7, W - 24, false, 7.5, C.muted, { height: 10, ellipsis: true });
    }
    y += h + 10;
  };

  if (failed.length) {
    ensure(320);
    if (y > 60) y += 6;
    y += heading("Findings", M, y, W, 16) + 4;
    for (const cat of cats.filter((c) => c.fail > 0)) {
      ensure(260);
      write(cat.name, M, y, W, true, 12.5, C.brand);
      y += 18;
      const parts = ["L3", "L2", "L1"].filter((lv) => cat[lv]).map((lv) => `${lv} ${cat[lv]} deviation${cat[lv] === 1 ? "" : "s"}`);
      write(parts.join("   |   "), M, y, W, false, 9, C.text);
      y += 18;
      const ordered = cat.rows
        .filter((r) => r.result === "fail")
        .sort((a, b) => b.level.localeCompare(a.level) || a.index - b.index);
      for (const r of ordered) {
        const photos = r.evidence.filter(isImageEv);
        if (!photos.length) findingCard(r, [], 0);
        for (let i = 0, part = 0; i < photos.length; i += PHOTOS_PER_CARD, part += 1) {
          findingCard(r, photos.slice(i, i + PHOTOS_PER_CARD), part);
        }
      }
      y += 6;
    }
  }

  /* ================================================================ */
  /* CORRECTIVE ACTION PLAN                                            */
  /* ================================================================ */
  const actions = Array.isArray(audit.correctiveActions) ? audit.correctiveActions : [];
  const now = new Date();
  const isDone = (a) => ["resolved", "verified", "closed", "completed"].includes(a.status) || a.resolvedAt;
  const overdue = actions.filter((a) => !isDone(a) && a.dueDate && new Date(a.dueDate) < now);
  {
    sectionTitle("Corrective Action Plan", 60);
    if (!actions.length) {
      const msg = failed.length
        ? "No corrective actions were recorded for this audit."
        : "No corrective actions are needed - no deviations were recorded.";
      ensure(40);
      card(M, y, W, 34);
      write(msg, M + 12, y + 12, W - 24, false, 9, C.muted);
      y += 46;
    } else {
      const cols = [
        { label: "Action", w: W - 24 - 120 - 80 - 80 - 64 },
        { label: "Responsible Person", w: 120 },
        { label: "Deadline", w: 80 },
        { label: "Completed", w: 80 },
        { label: "Status", w: 64 },
      ];
      actions.forEach((a, i) => {
        const values = [
          `${txt(a.title, `Action ${i + 1}`)}\n${txt(a.description, "")}`.trim(),
          txt(a.assignedToName),
          fmtDate(a.dueDate),
          a.resolvedAt ? fmtDate(a.resolvedAt) : "-",
          "",
        ];
        const rowH = Math.max(...values.map((v, j) => heightOf(v, false, 9, cols[j].w - 6))) + 34;
        ensure(rowH + 8);
        card(M, y, W, rowH);
        let x = M + 12;
        cols.forEach((col, j) => {
          write(col.label, x, y + 9, col.w - 6, false, 7.5, C.muted);
          if (j === 4) {
            const late = overdue.includes(a);
            const st = isDone(a) ? ["Completed", C.green, C.greenSoft] : late ? ["Overdue", C.red, C.redSoft] : ["Open", C.amber, C.amberSoft];
            pill(x, y + 22, st[0], st[1], st[2], 7);
          } else {
            write(values[j], x, y + 21, col.w - 6, j === 0, 9, C.ink);
          }
          x += col.w;
        });
        y += rowH + 8;
      });
    }
    y += 6;
  }

  /* ================================================================ */
  /* COMPLETE CHECKLIST                                                */
  /* ================================================================ */
  {
    ensure(200);
    if (y > 60) y += 10;
    y += heading("Complete Checklist", M, y, W, 16);
    write("Every question in this audit with the answer given, result, score, auditor comment and evidence photos.", M, y, W, false, 8.5, C.muted);
    y += 20;
    const RESULT = {
      pass: ["PASS", C.green, C.greenSoft],
      fail: ["FAIL", C.red, C.redSoft],
      not_applicable: ["N/A", C.grey, C.greySoft],
      pending: ["NOT ANSWERED", C.amber, C.amberSoft],
    };
    const TW = 104;
    const TH = 78;
    const PER_ROW = 4;
    for (const cat of cats) {
      ensure(80);
      write(`${cat.name}`, M, y, W - 120, true, 11.5, C.brand);
      write(`${cat.pass} passed  |  ${cat.fail} failed  |  ${cat.na} N/A`, M + W - 220, y + 2, 220, false, 8, C.muted, { align: "right" });
      y += 18;
      for (const r of cat.rows) {
        const qW = W - 24 - 30 - 150;
        const qText = `${r.question}`;
        const sub = [r.section, r.number, r.clause ? `Clause ${r.clause}` : ""].filter(Boolean).join("  |  ");
        const thumbs = r.evidence.filter(isImageEv);
        const thumbRows = Math.ceil(thumbs.length / PER_ROW);
        const h =
          12 +
          Math.max(heightOf(qText, true, 9, qW) + (sub ? heightOf(sub, false, 7.5, qW) + 2 : 0), 26) +
          (r.comment ? heightOf(`Comment: ${r.comment}`, false, 8, W - 24 - 30) + 4 : 0) +
          (thumbs.length ? thumbRows * (TH + 6) + 4 : 0) +
          8;
        ensure(h + 6);
        card(M, y, W, h);
        let yy = y + 10;
        font(true, 8, C.muted);
        doc.text(String(r.index).padStart(2, "0"), M + 10, yy + 1, { width: 22, lineBreak: false });
        const qh = write(qText, M + 36, yy, qW, true, 9, C.ink);
        if (sub) write(sub, M + 36, yy + qh + 1, qW, false, 7.5, C.muted);
        const st = RESULT[r.result] || RESULT.pending;
        const rx = M + W - 12 - 140;
        write("Answer", rx, yy, 60, false, 7, C.muted);
        write(r.answer, rx, yy + 9, 64, true, 8.5, C.ink, { height: 11, ellipsis: true });
        write("Score", rx + 66, yy, 30, false, 7, C.muted);
        write(r.result === "not_applicable" ? "-" : `${r.score}/${r.maxScore}`, rx + 66, yy + 9, 32, true, 8.5, C.ink);
        font(true, 7);
        pill(M + W - 12 - (doc.widthOfString(st[0]) + 12), yy + 4, st[0], st[1], st[2], 7);
        yy += Math.max(qh + (sub ? heightOf(sub, false, 7.5, qW) + 2 : 0), 26);
        if (r.comment) yy += write(`Comment: ${r.comment}`, M + 36, yy, W - 24 - 30, false, 8, C.text) + 4;
        thumbs.forEach((ev, i) => {
          const col = i % PER_ROW;
          const row = Math.floor(i / PER_ROW);
          photo(ev, M + 36 + col * (TW + 8), yy + 4 + row * (TH + 6), TW, TH, "");
        });
        y += h + 6;
      }
      y += 8;
    }
  }

  /* ================================================================ */
  /* CLOSURE & SIGN-OFF                                                */
  /* ================================================================ */
  {
    ensure(330);
    if (y > TOP + 60) y += 4;
    y += heading("Final Review & Closure", M, y, W, 16) + 4;
    const openActions = actions.filter((a) => !isDone(a));
    const nextDeadline = openActions
      .map((a) => a.dueDate)
      .filter(Boolean)
      .sort((a, b) => new Date(a) - new Date(b))[0];
    const tiles = [
      ["Total findings", String(failed.length)],
      ["Corrective actions", String(actions.length)],
      ["Open", String(openActions.length)],
      ["Completed", String(actions.length - openActions.length)],
      ["Overdue", String(overdue.length)],
      ["Final rating", overall.label],
    ];
    const tw = (W - 5 * 8) / 6;
    tiles.forEach(([label, value], i) => {
      const x = M + i * (tw + 8);
      card(x, y, tw, 52);
      write(label, x + 8, y + 9, tw - 16, false, 7.5, C.muted);
      write(value, x + 8, y + 24, tw - 16, true, i === 5 ? 9.5 : 15, i === 5 ? overall.color : C.ink);
    });
    y += 64;

    const follow = failed.length ? "Required" : "Not required";
    const finalComment = txt(audit.reviewNotes || audit.resultNotes || audit.auditorNotes, autoSummary);
    const ch = heightOf(finalComment, false, 9, W - 24) + 66;
    ensure(ch + 10);
    card(M, y, W, ch);
    write("Follow-up", M + 12, y + 10, 120, false, 7.5, C.muted);
    write(follow, M + 12, y + 21, 120, true, 10, failed.length ? C.amber : C.green);
    write("Follow-up date", M + 160, y + 10, 140, false, 7.5, C.muted);
    write(failed.length ? fmtDate(nextDeadline) : "-", M + 160, y + 21, 140, true, 10, C.ink);
    write("Final auditor comment", M + 12, y + 42, W - 24, true, 9, C.ink);
    write(finalComment, M + 12, y + 56, W - 24, false, 9, C.text);
    y += ch + 12;

    // Audit timeline
    const steps = [
      ["Assigned", audit.assignedAt || audit.createdAt, assignedByText ? `by ${assignedByText}` : ""],
      ["Scheduled", audit.scheduledDate || audit.startDate, ""],
      ["Started", audit.startedAt, auditorName],
      ["Submitted", audit.submittedAt, ""],
      [audit.reviewedAt ? "Reviewed" : "Completed", audit.reviewedAt || audit.completedAt, audit.reviewedAt ? txt(nameOf(reviewer), "") : ""],
    ];
    ensure(112);
    y += heading("Audit Timeline", M, y, W);
    card(M, y, W, 86);
    {
      const sx = M + 40;
      const ex = M + W - 40;
      const step = (ex - sx) / (steps.length - 1);
      const ly = y + 24;
      doc.moveTo(sx, ly).lineTo(ex, ly).lineWidth(2).stroke(C.greySoft);
      steps.forEach(([label, date, sub], i) => {
        const cx = sx + i * step;
        const doneStep = Boolean(date);
        if (i > 0 && doneStep && steps[i - 1][1]) doc.moveTo(cx - step, ly).lineTo(cx, ly).lineWidth(2).stroke(C.lime);
        doc.circle(cx, ly, 6.5).lineWidth(2).fillAndStroke(doneStep ? C.lime : "#FFFFFF", doneStep ? C.brand2 : C.faint);
        write(label, cx - 50, ly + 13, 100, true, 8.5, C.ink, { align: "center" });
        write(doneStep ? `${fmtDate(date)}${audit.startedAt && label === "Started" ? `  ${fmtTime(date)}` : ""}` : "-", cx - 50, ly + 26, 100, false, 7.5, C.text, { align: "center" });
        if (sub) write(sub, cx - 50, ly + 37, 100, false, 7, C.muted, { align: "center", height: 10, ellipsis: true });
      });
    }
    y += 98;

    // Invoice & payment (when an invoice exists)
    if (audit.invoiceNumber || audit.invoice) {
      ensure(70);
      card(M, y, W, 50);
      const items = [
        ["Invoice", txt(audit.invoiceNumber)],
        ["Payment status", txt(titleCase(audit.paymentStatus), "Pending")],
        ["Audit fee", Number(audit.totalAmount || 0) > 0 ? `${txt(audit.currency, "INR")} ${Number(audit.totalAmount).toLocaleString("en-IN")}` : "As per invoice"],
        ["Report generated", fmtDate(new Date())],
      ];
      const iw = (W - 24) / items.length;
      items.forEach(([label, value], i) => {
        write(label.toUpperCase(), M + 12 + i * iw, y + 12, iw - 8, true, 6.8, C.muted, { characterSpacing: 0.4 });
        write(value, M + 12 + i * iw, y + 25, iw - 8, true, 10, label === "Payment status" && /paid/i.test(value) ? C.green : C.ink);
      });
      y += 62;
    }

    write("This report was generated by BIZZCHECK from the audit data recorded by the auditor. Corrective actions and deadlines have been reviewed with the site representative.", M, y, W, false, 7.5, C.muted);
    y += 24;
  }

  /* ---------- footers ---------- */
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    doc.moveTo(M, PAGE_H - 30).lineTo(PAGE_W - M, PAGE_H - 30).lineWidth(0.5).stroke(C.border);
    font(true, 7, C.brand);
    doc.text("BIZZCHECK", M, PAGE_H - 22, { lineBreak: false });
    font(false, 7, C.muted);
    doc.text(`  |  Confidential audit report  |  ${txt(audit.auditNumber, "")}  |  Generated ${fmtDate(new Date())}`, M + 44, PAGE_H - 22, {
      lineBreak: false,
    });
    doc.text(`Page ${i + 1} of ${range.count}`, PAGE_W - M - 80, PAGE_H - 22, { width: 80, align: "right", lineBreak: false });
  }

  doc.end();
  await done;
  return Buffer.concat(chunks);
};

export default buildAuditReportPdf;
