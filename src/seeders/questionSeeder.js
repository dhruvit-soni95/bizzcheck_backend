
/* ============================================================
   BIZZCHECK — QUESTION SEEDER
   File: backend/src/seeders/questionSeeder.js

   Seeds the audit criteria extracted from the provided PDF.
   Uses existing AuditQuestion and AuditCategory models.
   ============================================================ */

import dotenv from "dotenv";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import AuditQuestion from "../models/AuditQuestion.js";
import AuditCategory from "../models/AuditCategory.js";

dotenv.config();

/* ============================================================
   CONFIGURATION
   ============================================================ */

const SEED_PREFIX = "ACE-REF-";

const SOURCE_REFERENCE = "3rd-P ACE";
const SOURCE_AUDIT_REFERENCE = "1PR604-01";
const SOURCE_STORE_REFERENCE = "R604-01";
const SOURCE_STORE_NAME = "Brooklin";
const SOURCE_VISIT_DATE = "2025-06-12";

/* ============================================================
   CATEGORIES
   ============================================================ */

const categoriesToSeed = [
  {
    name: "Food Safety",
    slug: "ace-food-safety",
    code: "ACE_FOOD_SAFETY",
    description:
      "Food Safety audit criteria referenced in the 3rd-P ACE report.",
    type: "food-safety",
    icon: "shield-check",
    color: "#06863B",
    order: 1,
    defaultDurationDays: 7,
    isActive: true,
    status: "active",
    visibility: "public",
    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
    },
  },
  {
    name: "Brand Standards",
    slug: "ace-brand-standards",
    code: "ACE_BRAND_STANDARDS",
    description:
      "Brand Standards audit criteria referenced in the 3rd-P ACE report.",
    type: "other",
    icon: "clipboard-check",
    color: "#2563EB",
    order: 2,
    defaultDurationDays: 7,
    isActive: true,
    status: "active",
    visibility: "public",
    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
    },
  },
  {
    name: "Local Standards",
    slug: "ace-local-standards",
    code: "ACE_LOCAL_STANDARDS",
    description:
      "Local Standards category shown in the source report summary.",
    type: "other",
    icon: "file-check",
    color: "#64748B",
    order: 3,
    defaultDurationDays: 7,
    isActive: true,
    status: "active",
    visibility: "public",
    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
    },
  },
];

/* ============================================================
   QUESTION DATA

   All questions use the fields from AuditQuestion.js.

   The source PDF reports 6 Food Safety L1 deviations and
   2 Brand Standards L1 deviations. The criterion entries
   below are not a claim that every displayed criterion was
   counted as an independent deviation.
   ============================================================ */

const questionsToSeed = [
  /* ----------------------------------------------------------
     FOOD SAFETY — PART 1
     ---------------------------------------------------------- */

  {
    questionNumber: `${SEED_PREFIX}FS-001`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Kitchen / BOH Structure and Surfaces",
    criterionCode: "6.04",

    question:
      "Restaurant BOH floors, walls, ceiling, vents/exhaust hoods, and shelving are in good repair.",

    shortQuestion:
      "Are BOH structures and surfaces in good repair?",

    description:
      "Inspect back-of-house floors, walls, ceilings, vents, exhaust hoods and shelving for damage or gaps.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect the BOH structures and record any defects. Photograph gaps or damage.",

    helpText:
      "The source report notes gaps in ceiling tiles that could allow pest entry.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (6.04)`,
    order: 1,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Ceiling tiles observed gaps that could lead to pest entry.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}FS-002`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Equipment / All Equipment",
    criterionCode: "7.06",

    question: "Only approved equipment and smallwares are in use.",

    shortQuestion: "Are all equipment and smallwares approved?",

    description:
      "Verify that equipment and smallwares being used in the restaurant are approved.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect equipment and smallwares in use. Record any unapproved items.",

    helpText:
      "The source report notes two unapproved sauce bottles at the cut table.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (7.06)`,
    order: 2,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Two unapproved sauce bottles were observed at the cut table.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}FS-003`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Equipment / Hot Holding and Storage",
    criterionCode: "2.04",

    question:
      "Hot holding and storage equipment meets the required temperature standard.",

    shortQuestion:
      "Does hot holding and storage equipment meet the temperature standard?",

    description:
      "Inspect hot holding and storage equipment and verify compliance with the applicable temperature standard.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect the equipment gauge and verify temperature using an appropriate internal thermometer or approved method.",

    helpText:
      "The source report notes a non-working external gauge and no internal thermometer. It records an ambient reading of 196.8°F as good.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (2.04)`,
    order: 3,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "External gauge not working, no internal thermometer, ambient reading 196.8°F noted as good.",
      sourceLevel: "L1",
    },
  },

  /* ----------------------------------------------------------
     FOOD SAFETY — PART 2
     ---------------------------------------------------------- */

  {
    questionNumber: `${SEED_PREFIX}FS-004`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Cleaning Systems, Methods and Supplies",
    criterionCode: "5.09",

    question:
      "Cleaning supplies (e.g., mops, mop buckets, etc.) are available and stored clean.",

    shortQuestion:
      "Are cleaning supplies available and stored clean?",

    description:
      "Check that required cleaning supplies are available and stored appropriately.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect cleaning supplies and confirm that mops are stored correctly while drying.",

    helpText:
      "The source report notes that a mop was not hanging while drying.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (5.09)`,
    order: 4,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment: "Mop not hanging when drying.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}FS-005`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Pest Issues or Harbourages",
    criterionCode: "6.02",

    question:
      "Pest control devices are evident, installed and maintained properly, and pest-control service is documented by an approved Pest Management Professional Vendor (PMP).",

    shortQuestion:
      "Are pest control devices correctly installed and maintained?",

    description:
      "Inspect pest control devices and verify installation, maintenance and applicable pest-control service records.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect pest-control device placement and maintenance. Check service documentation where applicable.",

    helpText:
      "The source report notes two MRTs with improper trap placement and traps not properly positioned against walls.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (6.02)`,
    order: 5,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Two MRTs observed with improper trap placement; traps not properly positioned against walls.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}FS-006`,
    categoryCode: "ACE_FOOD_SAFETY",
    categoryName: "Food Safety",
    section: "Storage and Protection from Contamination",
    criterionCode: "5.02",

    question:
      "Utensils, smallwares and food-contact surfaces are clean, cleanly stored and dry.",

    shortQuestion:
      "Are utensils, smallwares and food-contact surfaces clean, stored cleanly and dry?",

    description:
      "Inspect utensils, pans, containers, separators, lids and other food-contact items for cleanliness and proper drying and storage.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect food-contact items for cleanliness, dry storage and appropriate air-drying.",

    helpText:
      "The source report notes that pizza pans, insert pans and breadstick pans were not air-dried. It also notes debris on lids, separators or containers in the area described in the report.",

    referenceStandard: `${SOURCE_REFERENCE} Food Safety L1 (5.02)`,
    order: 6,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Pizza pans, insert pans and breadstick pans not air-dried; debris noted on lids, separators or containers.",
      sourceLevel: "L1",
    },
  },

  /* ----------------------------------------------------------
     BRAND STANDARDS — PART 3
     ---------------------------------------------------------- */

  {
    questionNumber: `${SEED_PREFIX}BS-001`,
    categoryCode: "ACE_BRAND_STANDARDS",
    categoryName: "Brand Standards",
    section: "Guest Area / Dining Area and Advertising Material",
    criterionCode: "1.07",

    question:
      "FOH floors, walls and ceilings/vents are clean and in good repair.",

    shortQuestion:
      "Are FOH floors, walls, ceilings and vents clean and in good repair?",

    description:
      "Inspect front-of-house floors, walls, ceilings, vents, doors, baseboards and fixtures.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect FOH surfaces and fixtures. Record any damage, loose fittings or required repairs.",

    helpText:
      "The source report notes a loose screw on a wall fixture and repairs needed to FOH walls, doors and baseboards.",

    referenceStandard: `${SOURCE_REFERENCE} Brand Standards L1 (1.07)`,
    order: 1,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Wall fixture had a loose screw; FOH walls, doors and baseboards needed repair.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}BS-002`,
    categoryCode: "ACE_BRAND_STANDARDS",
    categoryName: "Brand Standards",
    section: "Equipment / All Equipment — Cold Holding",
    criterionCode: "4.02",

    question: "Cold holding equipment is in good repair.",

    shortQuestion: "Is cold holding equipment in good repair?",

    description:
      "Inspect cold holding equipment for damage or defects affecting its condition.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect cold holding equipment doors, seals, flaps and other components for damage.",

    helpText:
      "The source report describes a damaged plastic flap in the middle of an upright freezer door.",

    referenceStandard: `${SOURCE_REFERENCE} Brand Standards L1 (4.02)`,
    order: 2,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "Damaged plastic flap in the middle of an upright freezer door.",
      sourceLevel: "L1",
    },
  },

  {
    questionNumber: `${SEED_PREFIX}BS-003`,
    categoryCode: "ACE_BRAND_STANDARDS",
    categoryName: "Brand Standards",
    section: "Equipment / All Equipment — Hot Holding",
    criterionCode: "4.02",

    question: "Hot holding equipment is in good repair.",

    shortQuestion: "Is hot holding equipment in good repair?",

    description:
      "Inspect hot holding equipment, including gauges and other operating components.",

    type: "yes_no",
    options: [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 1,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 2,
      },
    ],

    required: true,
    scoringEnabled: true,
    maxScore: 1,
    passingScore: 1,
    weight: 1,
    passingAnswer: "yes",
    failingAnswer: "no",

    evidenceRequired: true,
    evidenceRequiredOn: "fail",
    minimumEvidence: 1,
    maximumEvidence: 5,
    allowedEvidenceTypes: ["image", "document"],

    correctiveActionRequired: true,
    correctiveActionRequiredOn: "fail",

    auditorInstructions:
      "Inspect the holding cabinet and its gauges. Verify the equipment's condition and measurement method.",

    helpText:
      "The source report notes that the external gauge was not working and no internal thermometer was present. The ambient temperature was reported as good.",

    referenceStandard: `${SOURCE_REFERENCE} Brand Standards L1 (4.02)`,
    order: 3,
    isActive: true,
    version: 1,

    metadata: {
      source: SOURCE_REFERENCE,
      sourceAuditReference: SOURCE_AUDIT_REFERENCE,
      sourceStoreReference: SOURCE_STORE_REFERENCE,
      sourceStoreName: SOURCE_STORE_NAME,
      sourceVisitDate: SOURCE_VISIT_DATE,
      sourceComment:
        "External gauge of holding cabinet not working; no internal thermometer; ambient temperature reported as good.",
      sourceLevel: "L1",
    },
  },
];

/* ============================================================
   CATEGORY UPSERT
   ============================================================ */

async function upsertCategory(categoryData) {
  const {
    code,
    slug,
    name,
    ...updateFields
  } = categoryData;

  let category = await AuditCategory.findOne({
    $or: [{ code }, { slug }, { name }],
  });

  if (category) {
    category.name = name;
    category.slug = slug;
    category.code = code;

    for (const [key, value] of Object.entries(updateFields)) {
      category.set(key, value);
    }

    await category.save();

    return category;
  }

  category = await AuditCategory.create({
    name,
    slug,
    code,
    ...updateFields,
  });

  return category;
}

/* ============================================================
   SEED QUESTIONS
   ============================================================ */

async function seedQuestions() {
  const categoryMap = new Map();

  console.log("\n========================================");
  console.log("BIZZCHECK QUESTION SEEDER");
  console.log("========================================\n");

  /* Create or update categories. */

  for (const categoryData of categoriesToSeed) {
    const category = await upsertCategory(categoryData);

    categoryMap.set(category.code, category);

    console.log(
      `Category ready: ${category.name} (${category.code})`
    );
  }

  let createdCount = 0;
  let updatedCount = 0;

  /* Create or update questions by their stable questionNumber. */

  for (const questionData of questionsToSeed) {
    const category = categoryMap.get(questionData.categoryCode);

    if (!category) {
      throw new Error(
        `Category not found for question ${questionData.questionNumber}`
      );
    }

    const {
      categoryCode,
      ...questionFields
    } = questionData;

    const existingQuestion = await AuditQuestion.findOne({
      questionNumber: questionFields.questionNumber,
    });

    const updateData = {
      ...questionFields,
      category: category._id,
      categoryName: category.name,
    };

    if (existingQuestion) {
      for (const [key, value] of Object.entries(updateData)) {
        existingQuestion.set(key, value);
      }

      await existingQuestion.save();

      updatedCount += 1;

      console.log(`Updated: ${questionFields.questionNumber}`);
    } else {
      await AuditQuestion.create(updateData);

      createdCount += 1;

      console.log(`Created: ${questionFields.questionNumber}`);
    }
  }

  /* Rebuild category question references and counts. */

  for (const category of categoryMap.values()) {
    const activeQuestions = await AuditQuestion.find({
      category: category._id,
      isActive: true,
    })
      .select("_id")
      .sort({ order: 1 });

    category.questions = activeQuestions.map((question) => question._id);
    category.questionCount = activeQuestions.length;

    await category.save();

    console.log(
      `Category count updated: ${category.name} — ${activeQuestions.length} active questions`
    );
  }

  console.log("\n========================================");
  console.log("SEED COMPLETED");
  console.log("========================================");
  console.log(`New questions: ${createdCount}`);
  console.log(`Updated questions: ${updatedCount}`);
  console.log(`Total PDF-derived criteria: ${questionsToSeed.length}`);
  console.log("========================================\n");
}

/* ============================================================
   RUN SEEDER
   ============================================================ */

async function runSeeder() {
  try {
    await connectDB();

    await seedQuestions();
  } catch (error) {
    console.error("\nQUESTION SEEDER FAILED:");
    console.error(error);

    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  }
}

runSeeder();






























// // ============================================================
// // BIZZCHECK - AUDIT QUESTION SEEDER
// // backend/src/seeders/questionSeeder.js
// // ============================================================

// import mongoose from "mongoose";
// import dotenv from "dotenv";

// import AuditQuestion from "../models/AuditQuestion.js";
// import AuditCategory from "../models/AuditCategory.js";

// dotenv.config();

// // ============================================================
// // DATABASE
// // ============================================================

// const MONGODB_URI =
//   process.env.MONGODB_URI ||
//   process.env.MONGO_URI ||
//   "mongodb://127.0.0.1:27017/bizcheck";

// // ============================================================
// // DEMO CATEGORIES
// // ============================================================

// const categories = [
//   {
//     name: "Food Safety",
//     slug: "food-safety",
//     description:
//       "Food handling, storage, preparation, temperature control and food safety practices.",
//     code: "FOOD-SAFETY",
//     color: "#16a34a",
//     icon: "ShieldCheck",
//     order: 1,
//   },

//   {
//     name: "Hygiene & Sanitation",
//     slug: "hygiene-sanitation",
//     description:
//       "Restaurant cleanliness, personal hygiene, sanitation and cleaning procedures.",
//     code: "HYGIENE",
//     color: "#2563eb",
//     icon: "Sparkles",
//     order: 2,
//   },

//   {
//     name: "Kitchen Operations",
//     slug: "kitchen-operations",
//     description:
//       "Kitchen processes, equipment, preparation areas and operational standards.",
//     code: "KITCHEN",
//     color: "#f59e0b",
//     icon: "ChefHat",
//     order: 3,
//   },

//   {
//     name: "Storage & Inventory",
//     slug: "storage-inventory",
//     description:
//       "Food storage, labeling, expiry control, stock rotation and inventory practices.",
//     code: "STORAGE",
//     color: "#7c3aed",
//     icon: "Boxes",
//     order: 4,
//   },

//   {
//     name: "Staff & Personal Hygiene",
//     slug: "staff-personal-hygiene",
//     description:
//       "Employee hygiene, uniforms, hand washing and food-handler practices.",
//     code: "STAFF-HYGIENE",
//     color: "#db2777",
//     icon: "Users",
//     order: 5,
//   },

//   {
//     name: "Documentation & Compliance",
//     slug: "documentation-compliance",
//     description:
//       "Licenses, certificates, records and regulatory compliance documentation.",
//     code: "COMPLIANCE",
//     color: "#0891b2",
//     icon: "FileCheck",
//     order: 6,
//   },
// ];

// // ============================================================
// // DEMO QUESTIONS
// // ============================================================

// const questionData = [
//   // ==========================================================
//   // FOOD SAFETY
//   // ==========================================================

//   {
//     questionNumber: "FS-001",
//     categoryCode: "FOOD-SAFETY",
//     section: "Food Storage",

//     question:
//       "Are all refrigerated food items stored at the required safe temperature?",

//     shortQuestion: "Refrigerator temperature is safe",

//     description:
//       "Verify that refrigerated food is stored within the required food-safety temperature range.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image", "document"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Check the temperature display and, where applicable, verify using a calibrated thermometer.",

//     helpText:
//       "Record evidence if the refrigerator temperature is outside the acceptable range.",

//     referenceStandard:
//       "Food storage temperature control requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "FS-002",
//     categoryCode: "FOOD-SAFETY",
//     section: "Food Storage",

//     question:
//       "Are raw food items stored separately from ready-to-eat food items?",

//     shortQuestion: "Raw and ready-to-eat food separated",

//     description:
//       "Check whether raw meat, poultry, seafood and other raw ingredients are stored separately from ready-to-eat foods.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect refrigerators, freezers and dry storage areas.",

//     helpText:
//       "Look for cross-contamination risks caused by improper storage.",

//     referenceStandard:
//       "Food cross-contamination prevention requirement",

//     order: 2,
//   },

//   {
//     questionNumber: "FS-003",
//     categoryCode: "FOOD-SAFETY",
//     section: "Food Preparation",

//     question:
//       "Are food preparation surfaces cleaned and sanitized before food preparation?",

//     shortQuestion: "Preparation surfaces sanitized",

//     description:
//       "Verify that food-contact surfaces are properly cleaned and sanitized before use.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: false,

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect preparation counters, cutting boards and food-contact surfaces.",

//     helpText:
//       "Pay particular attention to surfaces used for raw and ready-to-eat food.",

//     referenceStandard:
//       "Food-contact surface sanitation requirement",

//     order: 3,
//   },

//   {
//     questionNumber: "FS-004",
//     categoryCode: "FOOD-SAFETY",
//     section: "Food Preparation",

//     question:
//       "Are food items protected from contamination during preparation?",

//     shortQuestion: "Food protected during preparation",

//     description:
//       "Check whether food is protected from dust, chemicals, pests, dirty equipment and other contamination sources.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Observe active food preparation and surrounding conditions.",

//     helpText:
//       "Look for uncovered food and possible sources of contamination.",

//     referenceStandard:
//       "Food contamination prevention requirement",

//     order: 4,
//   },

//   {
//     questionNumber: "FS-005",
//     categoryCode: "FOOD-SAFETY",
//     section: "Cooking",

//     question:
//       "Are cooked food items prepared using appropriate cooking temperatures and procedures?",

//     shortQuestion: "Food cooked safely",

//     description:
//       "Verify that food is cooked adequately and safe cooking procedures are followed.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: false,

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Observe cooking practices and verify temperature records if available.",

//     helpText:
//       "Ask the responsible kitchen employee about cooking temperature procedures.",

//     referenceStandard:
//       "Safe cooking practice requirement",

//     order: 5,
//   },

//   // ==========================================================
//   // HYGIENE
//   // ==========================================================

//   {
//     questionNumber: "HY-001",
//     categoryCode: "HYGIENE",
//     section: "Restaurant Cleanliness",

//     question:
//       "Are dining areas clean, organized and free from visible dirt or waste?",

//     shortQuestion: "Dining area is clean",

//     description:
//       "Inspect customer dining areas, tables, chairs, floors and surrounding areas.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect the dining area during normal operating conditions.",

//     helpText:
//       "Check tables, chairs, floors, walls and visible surfaces.",

//     referenceStandard:
//       "Restaurant cleanliness requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "HY-002",
//     categoryCode: "HYGIENE",
//     section: "Cleaning",

//     question:
//       "Are kitchen floors and work areas clean and free from excessive grease or waste?",

//     shortQuestion: "Kitchen floor is clean",

//     description:
//       "Inspect kitchen floors and work areas for grease, food waste and other contamination.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect floor areas around cooking and preparation stations.",

//     helpText:
//       "Pay attention to grease accumulation and food debris.",

//     referenceStandard:
//       "Kitchen sanitation requirement",

//     order: 2,
//   },

//   {
//     questionNumber: "HY-003",
//     categoryCode: "HYGIENE",
//     section: "Hand Washing",

//     question:
//       "Are hand-washing facilities available, clean and supplied with soap?",

//     shortQuestion: "Hand-washing facility available",

//     description:
//       "Verify availability of a clean hand-washing station with soap and suitable drying facilities.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 3,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect all relevant hand-washing stations.",

//     helpText:
//       "Check water supply, soap and hand-drying facilities.",

//     referenceStandard:
//       "Hand hygiene facility requirement",

//     order: 3,
//   },

//   // ==========================================================
//   // KITCHEN
//   // ==========================================================

//   {
//     questionNumber: "KO-001",
//     categoryCode: "KITCHEN",
//     section: "Kitchen Equipment",

//     question:
//       "Are kitchen equipment and utensils maintained in good working condition?",

//     shortQuestion: "Kitchen equipment is maintained",

//     description:
//       "Inspect major kitchen equipment, utensils and food preparation tools.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image", "document"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect visible equipment condition and maintenance records where available.",

//     helpText:
//       "Look for damaged, unsafe or poorly maintained equipment.",

//     referenceStandard:
//       "Kitchen equipment maintenance requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "KO-002",
//     categoryCode: "KITCHEN",
//     section: "Pest Control",

//     question:
//       "Is the kitchen free from visible signs of pest activity?",

//     shortQuestion: "No visible pest activity",

//     description:
//       "Inspect kitchen, storage and waste areas for insects, rodents or other pest activity.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image", "document"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect hidden and visible areas where pest activity could occur.",

//     helpText:
//       "Look for droppings, insects, damaged packaging or pest traps.",

//     referenceStandard:
//       "Pest control requirement",

//     order: 2,
//   },

//   // ==========================================================
//   // STORAGE
//   // ==========================================================

//   {
//     questionNumber: "ST-001",
//     categoryCode: "STORAGE",
//     section: "Food Labeling",

//     question:
//       "Are opened and prepared food items properly labeled with relevant dates?",

//     shortQuestion: "Food is properly labeled",

//     description:
//       "Verify that opened, prepared and stored food items are properly identified and dated.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect refrigerators, freezers and dry storage areas.",

//     helpText:
//       "Check preparation dates and use-by information.",

//     referenceStandard:
//       "Food labeling requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "ST-002",
//     categoryCode: "STORAGE",
//     section: "Stock Rotation",

//     question:
//       "Is FIFO (First In, First Out) or an equivalent stock rotation system being followed?",

//     shortQuestion: "FIFO stock rotation followed",

//     description:
//       "Verify that older stock is used before newer stock where appropriate.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 5,

//     allowedEvidenceTypes: ["image"],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Inspect food storage shelves and refrigerators for stock rotation practices.",

//     helpText:
//       "Look for expired or older products stored behind newer products.",

//     referenceStandard:
//       "Food stock rotation requirement",

//     order: 2,
//   },

//   // ==========================================================
//   // STAFF HYGIENE
//   // ==========================================================

//   {
//     questionNumber: "SH-001",
//     categoryCode: "STAFF-HYGIENE",
//     section: "Personal Hygiene",

//     question:
//       "Are food-handling employees wearing clean and appropriate uniforms or protective clothing?",

//     shortQuestion: "Staff uniforms are clean",

//     description:
//       "Observe employees who handle food and verify appropriate protective clothing.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: false,

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Observe food-handling staff during normal operations.",

//     helpText:
//       "Check cleanliness and suitability of uniforms and protective clothing.",

//     referenceStandard:
//       "Food-handler personal hygiene requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "SH-002",
//     categoryCode: "STAFF-HYGIENE",
//     section: "Hand Hygiene",

//     question:
//       "Do food-handling employees follow appropriate hand-washing practices?",

//     shortQuestion: "Staff wash hands properly",

//     description:
//       "Observe staff hand-washing behavior during food preparation and handling.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: false,

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Observe employees during food preparation, after breaks and after handling waste or raw food.",

//     helpText:
//       "Do not rely only on staff statements; observe actual practices.",

//     referenceStandard:
//       "Food-handler hand hygiene requirement",

//     order: 2,
//   },

//   // ==========================================================
//   // COMPLIANCE
//   // ==========================================================

//   {
//     questionNumber: "CO-001",
//     categoryCode: "COMPLIANCE",
//     section: "Licenses",

//     question:
//       "Are required restaurant licenses and registrations available and valid?",

//     shortQuestion: "Required licenses are valid",

//     description:
//       "Verify that required licenses, registrations and certificates are available and current.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 10,

//     allowedEvidenceTypes: [
//       "image",
//       "document",
//       "pdf",
//     ],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Review available licenses and registrations and verify expiry dates.",

//     helpText:
//       "Request copies of relevant documents where permitted.",

//     referenceStandard:
//       "Restaurant licensing and registration requirement",

//     order: 1,
//   },

//   {
//     questionNumber: "CO-002",
//     categoryCode: "COMPLIANCE",
//     section: "Records",

//     question:
//       "Are required food safety and cleaning records maintained and available for review?",

//     shortQuestion: "Required records maintained",

//     description:
//       "Check whether required monitoring, cleaning and food safety records are properly maintained.",

//     type: "yes_no",

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     passingAnswer: "yes",
//     failingAnswer: "no",

//     evidenceRequired: true,
//     evidenceRequiredOn: "fail",
//     minimumEvidence: 1,
//     maximumEvidence: 10,

//     allowedEvidenceTypes: [
//       "image",
//       "document",
//       "pdf",
//     ],

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Request relevant records and verify that entries are complete and current.",

//     helpText:
//       "Examples include cleaning schedules, temperature logs and pest-control records.",

//     referenceStandard:
//       "Food safety recordkeeping requirement",

//     order: 2,
//   },

//   // ==========================================================
//   // SINGLE CHOICE DEMO
//   // ==========================================================

//   {
//     questionNumber: "FS-006",
//     categoryCode: "FOOD-SAFETY",
//     section: "Temperature Monitoring",

//     question:
//       "How frequently are refrigerator temperatures normally recorded?",

//     shortQuestion: "Refrigerator temperature record frequency",

//     description:
//       "Select the frequency used by the restaurant for refrigerator temperature monitoring.",

//     type: "single_choice",

//     options: [
//       {
//         label: "Multiple times per day",
//         value: "multiple_times_daily",
//         score: 1,
//         isPassing: true,
//         order: 1,
//       },
//       {
//         label: "Once per day",
//         value: "once_daily",
//         score: 1,
//         isPassing: true,
//         order: 2,
//       },
//       {
//         label: "Occasionally",
//         value: "occasionally",
//         score: 0,
//         isPassing: false,
//         order: 3,
//       },
//       {
//         label: "No temperature records",
//         value: "none",
//         score: 0,
//         isPassing: false,
//         order: 4,
//       },
//     ],

//     required: true,

//     scoringEnabled: true,
//     maxScore: 1,
//     passingScore: 1,
//     weight: 1,

//     evidenceRequired: false,

//     correctiveActionRequired: true,
//     correctiveActionRequiredOn: "fail",

//     auditorInstructions:
//       "Review temperature logs and select the option that best represents the restaurant's normal practice.",

//     helpText:
//       "Ask for recent temperature records.",

//     referenceStandard:
//       "Temperature monitoring record requirement",

//     order: 6,
//   },

//   // ==========================================================
//   // TEXT QUESTION DEMO
//   // ==========================================================

//   {
//     questionNumber: "CO-003",
//     categoryCode: "COMPLIANCE",
//     section: "General Notes",

//     question:
//       "Enter any important compliance observation that should be recorded for this audit.",

//     shortQuestion: "Additional compliance observation",

//     description:
//       "Use this field for additional observations that are not covered by the standard questions.",

//     type: "text",

//     required: false,

//     scoringEnabled: false,
//     maxScore: 0,
//     passingScore: 0,
//     weight: 0,

//     evidenceRequired: false,

//     correctiveActionRequired: false,

//     auditorInstructions:
//       "Enter a concise and factual observation.",

//     helpText:
//       "Do not enter confidential information that is not relevant to the audit.",

//     referenceStandard: "",

//     order: 3,
//   },
// ];

// // ============================================================
// // CATEGORY HELPER
// // ============================================================

// async function createOrUpdateCategory(categoryData) {
//   const category = await AuditCategory.findOneAndUpdate(
//     {
//       $or: [
//         {
//           code: categoryData.code,
//         },
//         {
//           slug: categoryData.slug,
//         },
//         {
//           name: categoryData.name,
//         },
//       ],
//     },
//     {
//       $set: {
//         name: categoryData.name,
//         slug: categoryData.slug,
//         description: categoryData.description,
//         code: categoryData.code,
//         color: categoryData.color,
//         icon: categoryData.icon,
//         order: categoryData.order,
//         isActive: true,
//       },
//     },
//     {
//       returnDocument: "after",
//       upsert: true,
//       setDefaultsOnInsert: true,
//       runValidators: true,
//     }
//   );

//   return category;
// }

// // ============================================================
// // QUESTION SEEDER
// // ============================================================

// async function seedQuestions() {
//   console.log("");
//   console.log("==============================================");
//   console.log("   BIZZCHECK AUDIT QUESTION SEEDER");
//   console.log("==============================================");
//   console.log("");

//   try {
//     // --------------------------------------------------------
//     // CONNECT
//     // --------------------------------------------------------

//     console.log("Connecting to MongoDB...");

//     await mongoose.connect(MONGODB_URI);

//     console.log("MongoDB connected successfully.");
//     console.log("");

//     // --------------------------------------------------------
//     // CATEGORIES
//     // --------------------------------------------------------

//     console.log("Creating audit categories...");
//     console.log("");

//     const categoryMap = new Map();

//     for (const categoryData of categories) {
//       const category =
//         await createOrUpdateCategory(categoryData);

//       categoryMap.set(
//         categoryData.code,
//         category
//       );

//       console.log(
//         `✓ Category: ${category.name} (${category._id})`
//       );
//     }

//     console.log("");

//     // --------------------------------------------------------
//     // QUESTIONS
//     // --------------------------------------------------------

//     console.log("Creating audit questions...");
//     console.log("");

//     let createdCount = 0;
//     let updatedCount = 0;

//     for (const item of questionData) {
//       const category =
//         categoryMap.get(item.categoryCode);

//       if (!category) {
//         console.error(
//           `✗ Category not found: ${item.categoryCode}`
//         );

//         continue;
//       }

//       const {
//         categoryCode,
//         ...questionPayload
//       } = item;

//       const payload = {
//         ...questionPayload,

//         category: category._id,

//         categoryName: category.name,

//         isActive: true,

//         version: 1,

//         metadata: {
//           seeded: true,
//           seedSource: "questionSeeder.js",
//         },
//       };

//       const existing =
//         await AuditQuestion.findOne({
//           questionNumber:
//             item.questionNumber,
//         });

//       if (existing) {
//         Object.assign(
//           existing,
//           payload
//         );

//         await existing.save();

//         updatedCount++;

//         console.log(
//           `↻ Updated: ${item.questionNumber}`
//         );
//       } else {
//         await AuditQuestion.create(
//           payload
//         );

//         createdCount++;

//         console.log(
//           `✓ Created: ${item.questionNumber}`
//         );
//       }
//     }

//     // --------------------------------------------------------
//     // SUMMARY
//     // --------------------------------------------------------

//     const totalQuestions =
//       await AuditQuestion.countDocuments({
//         isActive: true,
//       });

//     const totalCategories =
//       await AuditCategory.countDocuments({
//         isActive: true,
//       });

//     console.log("");
//     console.log("==============================================");
//     console.log("           SEEDING COMPLETED");
//     console.log("==============================================");
//     console.log("");
//     console.log(
//       `Categories         : ${totalCategories}`
//     );
//     console.log(
//       `Questions created  : ${createdCount}`
//     );
//     console.log(
//       `Questions updated  : ${updatedCount}`
//     );
//     console.log(
//       `Active questions   : ${totalQuestions}`
//     );
//     console.log("");
//     console.log("==============================================");
//     console.log("");
//   } catch (error) {
//     console.error("");
//     console.error("==============================================");
//     console.error("           SEEDING FAILED");
//     console.error("==============================================");
//     console.error("");

//     console.error(error);

//     if (error?.name === "ValidationError") {
//       console.error("");
//       console.error("Validation details:");

//       Object.entries(error.errors).forEach(
//         ([field, validationError]) => {
//           console.error(
//             `- ${field}: ${validationError.message}`
//           );
//         }
//       );
//     }

//     throw error;
//   } finally {
//     await mongoose.disconnect();

//     console.log(
//       "MongoDB connection closed."
//     );
//   }
// }

// // ============================================================
// // RUN
// // ============================================================

// seedQuestions()
//   .then(() => {
//     process.exit(0);
//   })
//   .catch(() => {
//     process.exit(1);
//   });