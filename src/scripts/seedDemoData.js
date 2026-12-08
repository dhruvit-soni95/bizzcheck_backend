// backend/src/scripts/seedDemoData.js
//
// Demo data for BIZZCHECK. Safe to run more than once: existing records
// (matched by slug / question number) are left as they are.
//
//   node src/scripts/seedDemoData.js
//
// Adds:
//   - 2 published demo courses. Their lessons point to public sample videos
//     until real lesson videos are uploaded from the Courses page.
//   - Questions for the "Local Standards" audit category (the Food Safety /
//     Brand / Local rating used on the audit report). Food Safety and Brand
//     Standards already have questions, so only Local Standards is filled.

import dotenv from "dotenv";
import mongoose from "mongoose";

import AuditCategory from "../models/AuditCategory.js";
import AuditQuestion from "../models/AuditQuestion.js";
import Course from "../models/Course.js";
import User from "../models/User.js";

dotenv.config();

// Placeholder videos (public samples). Replace them with your own lesson videos.
const SAMPLE_VIDEO = {
  a: "https://media.w3.org/2010/05/sintel/trailer.mp4",
  b: "https://media.w3.org/2010/05/bunny/trailer.mp4",
  c: "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/720/Big_Buck_Bunny_720_10s_1MB.mp4",
  d: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
};

const lesson = (title, description, videoUrl, durationMinutes, order, isFreePreview = false) => ({
  title,
  description,
  type: "video",
  videoUrl,
  video: { provider: "external", processingStatus: "ready", isPrivate: false },
  durationMinutes,
  isFreePreview,
  order,
});

const COURSES = [
  {
    slug: "food-safety-essentials-for-restaurant-teams",
    title: "Food Safety Essentials for Restaurant Teams",
    shortTitle: "Food Safety Essentials",
    shortDescription: "Practical food-safety habits every kitchen and service team member needs, from receiving to serving.",
    description:
      "A hands-on course for restaurant, cafe and cloud-kitchen staff. Learn how to prevent contamination, control temperatures, keep the kitchen clean and pass your next food-safety audit with confidence. Built around the checkpoints BIZZCHECK auditors use on site.",
    category: "Food Safety",
    tags: ["food safety", "hygiene", "FSSAI", "kitchen"],
    level: "beginner",
    type: "paid",
    price: 999,
    originalPrice: 1999,
    requirements: ["No prior training needed", "Works on phone, tablet or computer"],
    learningOutcomes: [
      "Prevent cross-contamination between raw and ready-to-eat food",
      "Keep hot and cold food at safe temperatures",
      "Clean and sanitise food-contact surfaces correctly",
      "Prepare your kitchen for a food-safety audit",
    ],
    modules: [
      {
        title: "Foundations of food safety",
        description: "Why food safety matters and the main hazards in a kitchen.",
        order: 1,
        lessons: [
          lesson("Welcome and course overview", "What you will learn and how the course works.", SAMPLE_VIDEO.a, 5, 1, true),
          lesson("Biological, chemical and physical hazards", "The three hazard types and everyday examples.", SAMPLE_VIDEO.b, 12, 2),
        ],
      },
      {
        title: "Safe food handling",
        description: "Temperature control, storage and personal hygiene.",
        order: 2,
        lessons: [
          lesson("Temperature control: hot and cold holding", "Safe holding temperatures and how to check them.", SAMPLE_VIDEO.c, 15, 1),
          lesson("Storage, labelling and FIFO", "Storing, labelling and rotating stock correctly.", SAMPLE_VIDEO.d, 12, 2),
          lesson("Personal hygiene and hand washing", "Uniforms, hand washing and illness reporting.", SAMPLE_VIDEO.a, 10, 3),
        ],
      },
    ],
  },
  {
    slug: "restaurant-audit-readiness-and-brand-standards",
    title: "Restaurant Audit Readiness & Brand Standards",
    shortTitle: "Audit Readiness",
    shortDescription: "Get your outlet audit-ready: daily checks, brand standards, documentation and corrective actions.",
    description:
      "For managers and supervisors. Understand how a BIZZCHECK audit is scored, run daily self-checks, keep the dining area and equipment at brand standard, maintain the documents auditors ask for and close findings with a clear corrective action plan.",
    category: "Restaurant Management",
    tags: ["audit", "brand standards", "management", "compliance"],
    level: "intermediate",
    type: "paid",
    price: 1499,
    originalPrice: 2499,
    requirements: ["Experience working in a restaurant, cafe or hotel kitchen"],
    learningOutcomes: [
      "Understand L1 / L2 / L3 findings and how ratings are calculated",
      "Run a daily opening and closing checklist",
      "Keep licences and records ready for inspection",
      "Write corrective actions with owners and deadlines",
    ],
    modules: [
      {
        title: "How audits work",
        description: "Scoring, ratings and what auditors look for.",
        order: 1,
        lessons: [
          lesson("Inside a BIZZCHECK audit", "The audit flow from visit to report.", SAMPLE_VIDEO.b, 8, 1, true),
          lesson("Findings, levels and ratings", "How L1, L2 and L3 findings affect the visit rating.", SAMPLE_VIDEO.c, 14, 2),
        ],
      },
      {
        title: "Staying audit-ready",
        description: "Daily habits, brand standards and documentation.",
        order: 2,
        lessons: [
          lesson("Daily self-check routine", "A simple opening and closing checklist.", SAMPLE_VIDEO.d, 12, 1),
          lesson("Front-of-house brand standards", "Dining area, equipment condition and presentation.", SAMPLE_VIDEO.a, 12, 2),
          lesson("Documents and corrective actions", "Licences, records and closing findings on time.", SAMPLE_VIDEO.b, 15, 3),
        ],
      },
    ],
  },
];

const yesNo = [
  { label: "Yes", value: "yes", score: 1, isPassing: true, order: 1 },
  { label: "No", value: "no", score: 0, isPassing: false, order: 2 },
];

const LOCAL_QUESTIONS = [
  {
    questionNumber: "BZ-LS-001",
    section: "Licences / Food Business Registration",
    question: "A valid FSSAI licence or registration is displayed where customers can see it.",
    shortQuestion: "Is a valid FSSAI licence displayed?",
    description: "Check that the FSSAI licence or registration is current, matches the business name and address, and is displayed prominently.",
    auditorInstructions: "Photograph the displayed licence and note its number and expiry date.",
    level: "L2",
    weight: 2,
    criterionCode: "LS 1.01",
  },
  {
    questionNumber: "BZ-LS-002",
    section: "Licences / Trade and Fire Safety",
    question: "Trade / shop licence and fire-safety certificate (where required) are valid and available on site.",
    shortQuestion: "Are the trade licence and fire-safety certificate valid?",
    description: "Ask for the local trade or shop licence and, where applicable, the fire NOC. Check validity dates.",
    auditorInstructions: "Record expiry dates. Mark No if any required document is missing or expired.",
    level: "L2",
    weight: 2,
    criterionCode: "LS 1.02",
  },
  {
    questionNumber: "BZ-LS-003",
    section: "Staff / Medical Fitness",
    question: "Medical fitness certificates are available for all food handlers and are less than one year old.",
    shortQuestion: "Do all food handlers have current medical fitness certificates?",
    description: "Check the medical fitness records of food handlers on the current roster.",
    auditorInstructions: "Sample at least three food handlers on duty.",
    level: "L1",
    weight: 1,
    criterionCode: "LS 2.01",
  },
  {
    questionNumber: "BZ-LS-004",
    section: "Water / Potable Water Testing",
    question: "A potable water test report from an accredited laboratory is available and less than six months old.",
    shortQuestion: "Is a recent potable water test report available?",
    description: "Water used for cooking, drinking and cleaning must be tested regularly by an accredited laboratory.",
    auditorInstructions: "Note the report date and laboratory name.",
    level: "L1",
    weight: 1,
    criterionCode: "LS 3.01",
  },
  {
    questionNumber: "BZ-LS-005",
    section: "Pest Control / Service Records",
    question: "Pest-control service records from a licensed vendor are up to date for the last three months.",
    shortQuestion: "Are pest-control service records up to date?",
    description: "Check the pest-control contract and service reports for the last three months.",
    auditorInstructions: "Photograph the latest service report.",
    level: "L1",
    weight: 1,
    criterionCode: "LS 4.01",
  },
  {
    questionNumber: "BZ-LS-006",
    section: "Waste / Waste Segregation and Oil Disposal",
    question: "Wet and dry waste are segregated, and used cooking oil is disposed of through an authorised collector.",
    shortQuestion: "Is waste segregated and used oil disposed of correctly?",
    description: "Check waste bins, segregation at source and records of used cooking oil handed to an authorised collector.",
    auditorInstructions: "Photograph waste bins and the used-oil disposal record.",
    level: "L1",
    weight: 1,
    criterionCode: "LS 5.01",
  },
];

const connectionString = process.env.MONGODB_URI || process.env.MONGO_URI || "mongodb://127.0.0.1:27017/Bizzcheck";

const nextCourseNumber = async () => {
  const year = new Date().getFullYear();
  const last = await Course.findOne({ courseNumber: new RegExp(`^COURSE-${year}-`) }).sort({ courseNumber: -1 }).select("courseNumber").lean();
  const n = last ? Number(String(last.courseNumber).split("-").pop()) + 1 : 1;
  return `COURSE-${year}-${String(n).padStart(5, "0")}`;
};

const seedCourses = async (author) => {
  let created = 0;
  for (const data of COURSES) {
    if (await Course.exists({ slug: data.slug })) {
      console.log(`  course exists, skipped: ${data.title}`);
      continue;
    }
    const course = new Course({
      ...data,
      courseNumber: await nextCourseNumber(),
      currency: "INR",
      instructorName: "BIZZCHECK Training Team",
      instructorBio: "Food-safety auditors and trainers from the BIZZCHECK team.",
      certificateAvailable: true,
      certificateName: `${data.shortTitle} Certificate`,
      certificateSettings: { title: "Certificate of Completion", organizationName: "BIZZCHECK" },
      enrollmentEnabled: true,
      status: "published",
      isActive: true,
      isFeatured: true,
      metaTitle: `${data.title} | BIZZCHECK`,
      metaDescription: data.shortDescription,
      keywords: data.tags,
      createdBy: author?._id || null,
      createdByName: author ? [author.firstName, author.lastName].filter(Boolean).join(" ") : "",
      metadata: { demo: true },
    });
    await course.save();
    created += 1;
    console.log(`  course created: ${course.courseNumber} ${course.title}`);
  }
  return created;
};

const seedLocalStandards = async () => {
  const category =
    (await AuditCategory.findOne({ code: "ACE_LOCAL_STANDARDS" })) || (await AuditCategory.findOne({ name: /^local standards$/i }));
  if (!category) {
    console.log("  Local Standards category not found - skipped questions.");
    return 0;
  }
  const existing = await AuditQuestion.countDocuments({ category: category._id });
  if (existing > 0) {
    console.log(`  Local Standards already has ${existing} question(s) - skipped.`);
    return 0;
  }
  let created = 0;
  for (const [i, q] of LOCAL_QUESTIONS.entries()) {
    if (await AuditQuestion.exists({ questionNumber: q.questionNumber })) continue;
    const doc = await AuditQuestion.create({
      ...q,
      category: category._id,
      categoryName: category.name,
      type: "yes_no",
      options: yesNo,
      required: true,
      scoringEnabled: true,
      maxScore: 1,
      passingScore: 1,
      passingAnswer: "yes",
      failingAnswer: "no",
      evidenceRequired: true,
      evidenceRequiredOn: "fail",
      minimumEvidence: 1,
      maximumEvidence: 5,
      allowedEvidenceTypes: ["image", "document"],
      correctiveActionRequired: true,
      correctiveActionRequiredOn: "fail",
      referenceStandard: `BIZZCHECK Local Standards ${q.level} (${q.criterionCode})`,
      order: i + 1,
      isActive: true,
      metadata: { source: "BIZZCHECK audit template", sourceLevel: q.level, criterionCode: q.criterionCode },
    });
    category.questions = [...(category.questions || []), doc._id];
    created += 1;
  }
  await category.save();
  console.log(`  Local Standards questions created: ${created}`);
  return created;
};

const run = async () => {
  await mongoose.connect(connectionString);
  try {
    const author = await User.findOne({ role: "superadmin" }).select("firstName lastName").lean();
    console.log("Courses");
    await seedCourses(author);
    console.log("Audit questions");
    await seedLocalStandards();
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((error) => {
  console.error("Seeding failed:", error.message);
  process.exitCode = 1;
});
