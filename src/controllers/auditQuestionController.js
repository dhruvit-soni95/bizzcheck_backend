// ============================================================
// AUDIT QUESTION CONTROLLER
// backend/src/controllers/auditQuestionController.js
// ============================================================

import mongoose from "mongoose";

import AuditQuestion from "../models/AuditQuestion.js";
import AuditCategory from "../models/AuditCategory.js";
import User from "../models/User.js";

// ============================================================
// CONSTANTS
// ============================================================

const ALLOWED_QUESTION_TYPES = [
  "yes_no",
  "single_choice",
  "multiple_choice",
  "text",
  "number",
  "rating",
  "date",
];

const ALLOWED_STATUSES = [
  "active",
  "inactive",
];

const CATEGORY_SELECT = [
  "name",
  "slug",
  "code",
  "description",
  "type",
  "status",
  "isActive",
  "auditCount",
  "questionCount",
  "defaultDurationDays",
  "passingScore",
  "passingPercentage",
  "order",
  "color",
].join(" ");

const USER_SELECT = [
  "firstName",
  "lastName",
  "name",
  "fullName",
  "email",
  "role",
].join(" ");

// ============================================================
// HELPERS
// ============================================================

const isValidObjectId = (id) => {
  return Boolean(
    id &&
      mongoose.Types.ObjectId.isValid(id)
  );
};

// ------------------------------------------------------------
// Get ID
// ------------------------------------------------------------

const getId = (value) => {
  if (!value) {
    return null;
  }

  if (
    typeof value === "string" ||
    typeof value === "number"
  ) {
    return String(value);
  }

  if (value._id) {
    return value._id.toString();
  }

  if (value.id) {
    return value.id.toString();
  }

  return null;
};

// ------------------------------------------------------------
// User name
// ------------------------------------------------------------

const getUserName = (user) => {
  if (!user) {
    return "System";
  }

  if (user.name) {
    return user.name;
  }

  if (user.fullName) {
    return user.fullName;
  }

  const firstName =
    user.firstName || "";

  const lastName =
    user.lastName || "";

  const fullName =
    `${firstName} ${lastName}`.trim();

  return (
    fullName ||
    user.email ||
    "System"
  );
};

// ------------------------------------------------------------
// Normalize question type
// ------------------------------------------------------------

const normalizeQuestionType = (
  value
) => {
  if (!value) {
    return "yes_no";
  }

  const normalized =
    String(value)
      .trim()
      .toLowerCase();

  return ALLOWED_QUESTION_TYPES.includes(
    normalized
  )
    ? normalized
    : null;
};

// ------------------------------------------------------------
// Normalize status
// ------------------------------------------------------------

const normalizeStatus = (
  value
) => {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return "active";
  }

  const normalized =
    String(value)
      .trim()
      .toLowerCase();

  return ALLOWED_STATUSES.includes(
    normalized
  )
    ? normalized
    : null;
};

// ------------------------------------------------------------
// Convert status -> isActive
// ------------------------------------------------------------

const statusToIsActive = (
  status
) => {
  return status === "active";
};

// ------------------------------------------------------------
// Convert isActive -> status
// ------------------------------------------------------------

const isActiveToStatus = (
  isActive
) => {
  return isActive
    ? "active"
    : "inactive";
};

// ------------------------------------------------------------
// Create slug/value for option
// ------------------------------------------------------------

const createOptionValue = (
  value = ""
) => {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
};

// ------------------------------------------------------------
// Clean frontend options
//
// Frontend sends:
// ["Yes", "No"]
//
// MongoDB stores:
// [
//   {
//     label: "Yes",
//     value: "yes",
//     score: 1,
//     isPassing: true,
//     order: 0
//   }
// ]
// ------------------------------------------------------------

const cleanOptions = (
  options,
  questionType
) => {
  if (
    questionType === "yes_no"
  ) {
    return [
      {
        label: "Yes",
        value: "yes",
        score: 1,
        isPassing: true,
        order: 0,
      },
      {
        label: "No",
        value: "no",
        score: 0,
        isPassing: false,
        order: 1,
      },
    ];
  }

  if (
    questionType !==
      "single_choice" &&
    questionType !==
      "multiple_choice"
  ) {
    return [];
  }

  if (!Array.isArray(options)) {
    return [];
  }

  const cleaned = [];

  const seen = new Set();

  options.forEach(
    (option, index) => {
      let label = "";
      let value = "";
      let score = 0;
      let isPassing = true;

      // ------------------------------------------------------
      // Support frontend string
      // ------------------------------------------------------

      if (
        typeof option === "string"
      ) {
        label =
          option.trim();

        value =
          createOptionValue(
            label
          );

        score = 0;
        isPassing = true;
      }

      // ------------------------------------------------------
      // Support existing MongoDB object
      // ------------------------------------------------------

      else if (
        option &&
        typeof option === "object"
      ) {
        label =
          String(
            option.label ||
              option.value ||
              ""
          ).trim();

        value =
          String(
            option.value ||
              createOptionValue(
                label
              )
          ).trim();

        score =
          Number.isFinite(
            Number(option.score)
          )
            ? Number(option.score)
            : 0;

        isPassing =
          option.isPassing !==
          undefined
            ? Boolean(
                option.isPassing
              )
            : true;
      }

      if (!label) {
        return;
      }

      const duplicateKey =
        label.toLowerCase();

      if (
        seen.has(duplicateKey)
      ) {
        return;
      }

      seen.add(duplicateKey);

      cleaned.push({
        label,
        value:
          value ||
          createOptionValue(
            label
          ),
        score,
        isPassing,
        order: index,
      });
    }
  );

  return cleaned;
};

// ------------------------------------------------------------
// Generate unique question number
// ------------------------------------------------------------

const generateQuestionNumber =
  async () => {
    const prefix = "AQ";

    for (let attempt = 0; attempt < 5; attempt++) {
      const timestamp =
        Date.now();

      const random =
        Math.floor(
          1000 +
            Math.random() *
              9000
        );

      const questionNumber =
        `${prefix}-${timestamp}-${random}`;

      const exists =
        await AuditQuestion.exists({
          questionNumber,
        });

      if (!exists) {
        return questionNumber;
      }
    }

    // Extremely unlikely fallback
    return `AQ-${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;
  };

// ------------------------------------------------------------
// Normalize incoming request
// ------------------------------------------------------------

const normalizeQuestionData = (
  body = {}
) => {
  const questionType =
    normalizeQuestionType(
      body.questionType ??
        body.type
    );

  const status =
    normalizeStatus(
      body.status ??
        (
          body.isActive ===
          false
            ? "inactive"
            : body.isActive ===
              true
            ? "active"
            : "active"
        )
    );

  const categoryId =
    body.categoryId ||
    body.category ||
    "";

  let points =
    body.points;

  if (
    points === undefined ||
    points === null ||
    points === ""
  ) {
    points =
      body.maxScore;
  }

  points =
    Number(points);

  if (
    !Number.isFinite(points)
  ) {
    points = 1;
  }

  let order =
    body.order;

  order =
    Number(order);

  if (
    !Number.isFinite(order)
  ) {
    order = 0;
  }

  const required =
    body.required !==
      undefined
      ? Boolean(
          body.required
        )
      : true;

  const allowNotes =
    body.allowNotes !==
      undefined
      ? Boolean(
          body.allowNotes
        )
      : true;

  const placeholder =
    typeof body.placeholder ===
    "string"
      ? body.placeholder.trim()
      : "";

  const helpText =
    typeof body.helpText ===
    "string"
      ? body.helpText.trim()
      : "";

  const options =
    cleanOptions(
      body.options,
      questionType
    );

  return {
    categoryId,
    section:
      typeof body.section ===
      "string"
        ? body.section.trim()
        : "",
    question:
      typeof body.question ===
      "string"
        ? body.question.trim()
        : "",
    description:
      typeof body.description ===
      "string"
        ? body.description.trim()
        : "",
    questionType,
    options,
    required,
    status,
    isActive:
      statusToIsActive(
        status
      ),
    points,
    order,
    helpText,
    placeholder,
    allowNotes,
  };
};

// ============================================================
// VALIDATE QUESTION DATA
// ============================================================

const validateQuestionData =
  async (data) => {
    const errors = [];

    // --------------------------------------------------------
    // QUESTION
    // --------------------------------------------------------

    if (!data.question) {
      errors.push(
        "Question is required"
      );
    }

    if (
      data.question &&
      data.question.length > 2000
    ) {
      errors.push(
        "Question cannot exceed 2000 characters"
      );
    }

    // --------------------------------------------------------
    // SECTION
    // --------------------------------------------------------

    if (
      data.section &&
      data.section.length > 200
    ) {
      errors.push(
        "Section cannot exceed 200 characters"
      );
    }

    // --------------------------------------------------------
    // TYPE
    // --------------------------------------------------------

    if (!data.questionType) {
      errors.push(
        "Valid questionType is required"
      );
    }

    // --------------------------------------------------------
    // STATUS
    // --------------------------------------------------------

    if (!data.status) {
      errors.push(
        "Valid status is required"
      );
    }

    // --------------------------------------------------------
    // CATEGORY
    // --------------------------------------------------------

    if (!data.categoryId) {
      errors.push(
        "categoryId is required"
      );
    } else if (
      !isValidObjectId(
        data.categoryId
      )
    ) {
      errors.push(
        "Invalid categoryId"
      );
    } else {
      const category =
        await AuditCategory.findById(
          data.categoryId
        ).lean();

      if (!category) {
        errors.push(
          "Audit category not found"
        );
      }
    }

    // --------------------------------------------------------
    // POINTS
    // --------------------------------------------------------

    if (
      !Number.isFinite(
        data.points
      )
    ) {
      errors.push(
        "Points must be a valid number"
      );
    }

    if (
      Number.isFinite(
        data.points
      ) &&
      data.points < 0
    ) {
      errors.push(
        "Points cannot be negative"
      );
    }

    // --------------------------------------------------------
    // ORDER
    // --------------------------------------------------------

    if (
      !Number.isFinite(
        data.order
      )
    ) {
      errors.push(
        "Order must be a valid number"
      );
    }

    if (
      Number.isFinite(
        data.order
      ) &&
      data.order < 0
    ) {
      errors.push(
        "Order cannot be negative"
      );
    }

    // --------------------------------------------------------
    // OPTIONS
    // --------------------------------------------------------

    if (
      data.questionType ===
        "single_choice" ||
      data.questionType ===
        "multiple_choice"
    ) {
      if (
        !Array.isArray(
          data.options
        ) ||
        data.options.length === 0
      ) {
        errors.push(
          "At least one option is required for choice questions"
        );
      }
    }

    // --------------------------------------------------------
    // YES / NO
    // --------------------------------------------------------

    if (
      data.questionType ===
      "yes_no"
    ) {
      if (
        !Array.isArray(
          data.options
        ) ||
        data.options.length !== 2
      ) {
        errors.push(
          "Yes/No questions must use Yes and No options"
        );
      }
    }

    return errors;
  };

// ============================================================
// UPDATE CATEGORY QUESTION COUNT
// ============================================================

const updateCategoryQuestionCount =
  async (categoryId) => {
    if (
      !categoryId ||
      !isValidObjectId(
        categoryId
      )
    ) {
      return;
    }

    const count =
      await AuditQuestion.countDocuments(
        {
          category:
            categoryId,
          isActive: true,
        }
      );

    await AuditCategory.findByIdAndUpdate(
      categoryId,
      {
        $set: {
          questionCount:
            count,
        },
      }
    );
  };

// ============================================================
// ADD QUESTION TO CATEGORY
// ============================================================

const addQuestionToCategory =
  async (
    categoryId,
    questionId
  ) => {
    if (
      !categoryId ||
      !questionId
    ) {
      return;
    }

    await AuditCategory.findByIdAndUpdate(
      categoryId,
      {
        $addToSet: {
          questions:
            questionId,
        },
      }
    );

    await updateCategoryQuestionCount(
      categoryId
    );
  };

// ============================================================
// REMOVE QUESTION FROM CATEGORY
// ============================================================

const removeQuestionFromCategory =
  async (
    categoryId,
    questionId
  ) => {
    if (
      !categoryId ||
      !questionId
    ) {
      return;
    }

    await AuditCategory.findByIdAndUpdate(
      categoryId,
      {
        $pull: {
          questions:
            questionId,
        },
      }
    );

    await updateCategoryQuestionCount(
      categoryId
    );
  };

// ============================================================
// FORMAT OPTION
// ============================================================

const formatOption = (
  option
) => {
  if (!option) {
    return null;
  }

  if (
    typeof option === "string"
  ) {
    return option;
  }

  return (
    option.label ||
    option.value ||
    ""
  );
};

// ============================================================
// FORMAT QUESTION
// ============================================================
//
// Converts MongoDB structure into the structure expected by
// AuditQuestions.tsx.
//

const formatQuestion = (
  question
) => {
  if (!question) {
    return null;
  }

  const obj =
    typeof question.toObject ===
    "function"
      ? question.toObject({
          virtuals: true,
        })
      : {
          ...question,
        };

  const category =
    obj.category &&
    typeof obj.category ===
      "object"
      ? obj.category
      : null;

  const createdBy =
    obj.createdBy &&
    typeof obj.createdBy ===
      "object"
      ? obj.createdBy
      : null;

  const categoryId =
    getId(
      category
    ) ||
    (
      typeof obj.category ===
      "string"
        ? obj.category
        : null
    ) ||
    null;

  const createdById =
    getId(
      createdBy
    );

  const metadata =
    obj.metadata &&
    typeof obj.metadata ===
      "object"
      ? obj.metadata
      : {};

  const uiMetadata =
    metadata.ui &&
    typeof metadata.ui ===
      "object"
      ? metadata.ui
      : {};

  const status =
    isActiveToStatus(
      obj.isActive !==
        undefined
        ? obj.isActive
        : true
    );

  const questionType =
    obj.type ||
    "yes_no";

  const formattedOptions =
    Array.isArray(
      obj.options
    )
      ? obj.options.map(
          formatOption
        )
      : [];

  return {
    ...obj,

    id: getId(obj),

    _id: obj._id,

    questionNumber:
      obj.questionNumber ||
      "",

    question:
      obj.question || "",

    shortQuestion:
      obj.shortQuestion ||
      "",

    description:
      obj.description ||
      "",

    category: category
      ? {
          ...category,

          id: getId(
            category
          ),

          _id:
            category._id,

          name:
            category.name ||
            "",

          code:
            category.code ||
            "",

          description:
            category.description ||
            "",

          status:
            category.status ||
            (
              category.isActive
                ? "active"
                : "inactive"
            ),

          auditCount:
            Number(
              category.auditCount ||
                0
            ),

          questionCount:
            Number(
              category.questionCount ||
                0
            ),

          defaultDurationDays:
            Number(
              category.defaultDurationDays ||
                1
            ),

          passingScore:
            Number(
              category.passingScore ??
                category.passingPercentage ??
                0
            ),

          order:
            Number(
              category.order ||
                0
            ),

          color:
            category.color ||
            "",
        }
      : null,

    categoryId,

    section:
      obj.section || "",

    questionType,

    options:
      formattedOptions,

    required:
      obj.required !==
        undefined
        ? Boolean(
            obj.required
          )
        : true,

    status,

    points:
      obj.maxScore !==
        undefined
        ? Number(
            obj.maxScore
          )
        : 1,

    maxScore:
      obj.maxScore !==
        undefined
        ? Number(
            obj.maxScore
          )
        : 1,

    passingScore:
      obj.passingScore !==
        undefined
        ? Number(
            obj.passingScore
          )
        : 1,

    weight:
      obj.weight !==
        undefined
        ? Number(
            obj.weight
          )
        : 1,

    order:
      obj.order !==
        undefined
        ? Number(
            obj.order
          )
        : 0,

    helpText:
      obj.helpText ||
      "",

    placeholder:
      uiMetadata.placeholder ||
      "",

    allowNotes:
      uiMetadata.allowNotes !==
        undefined
        ? Boolean(
            uiMetadata.allowNotes
          )
        : true,

    createdBy: createdBy
      ? {
          ...createdBy,

          id: createdById,

          _id:
            createdBy._id,

          name:
            getUserName(
              createdBy
            ),

          email:
            createdBy.email ||
            "",
        }
      : null,
  };
};

// ============================================================
// POPULATE QUESTION
// ============================================================

const populateQuestion =
  (query) => {
    return query
      .populate({
        path: "category",
        model: "AuditCategory",
        select:
          CATEGORY_SELECT,
      })
      .populate({
        path: "createdBy",
        model: "User",
        select:
          USER_SELECT,
      })
      .populate({
        path: "updatedBy",
        model: "User",
        select:
          USER_SELECT,
      });
  };

// ============================================================
// GET ALL AUDIT QUESTIONS
// GET /api/audit-questions
// ============================================================

export const getAuditQuestions =
  async (req, res) => {
    try {
      let {
        page = 1,
        limit = 10,
        search = "",
        categoryId = "",
        status = "",
        questionType = "",
        section = "",
      } = req.query;

      page = Math.max(
        Number(page) || 1,
        1
      );

      limit = Math.min(
        Math.max(
          Number(limit) || 10,
          1
        ),
        100
      );

      const skip =
        (page - 1) *
        limit;

      const filter = {};

      // ------------------------------------------------------
      // SEARCH
      // ------------------------------------------------------

      if (
        search &&
        String(search).trim()
      ) {
        const searchText =
          String(search).trim();

        filter.$or = [
          {
            question: {
              $regex:
                searchText,
              $options: "i",
            },
          },
          {
            description: {
              $regex:
                searchText,
              $options: "i",
            },
          },
          {
            section: {
              $regex:
                searchText,
              $options: "i",
            },
          },
          {
            helpText: {
              $regex:
                searchText,
              $options: "i",
            },
          },
          {
            questionNumber: {
              $regex:
                searchText,
              $options: "i",
            },
          },
          {
            categoryName: {
              $regex:
                searchText,
              $options: "i",
            },
          },
        ];
      }

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      if (categoryId) {
        if (
          !isValidObjectId(
            categoryId
          )
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid categoryId",
          });
        }

        filter.category =
          categoryId;
      }

      // ------------------------------------------------------
      // STATUS
      // ------------------------------------------------------

      if (status) {
        const normalizedStatus =
          normalizeStatus(
            status
          );

        if (
          !normalizedStatus
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid status. Allowed values: active, inactive",
          });
        }

        filter.isActive =
          normalizedStatus ===
          "active";
      }

      // ------------------------------------------------------
      // QUESTION TYPE
      // ------------------------------------------------------

      if (questionType) {
        const normalizedType =
          normalizeQuestionType(
            questionType
          );

        if (!normalizedType) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid questionType",
          });
        }

        filter.type =
          normalizedType;
      }

      // ------------------------------------------------------
      // SECTION
      // ------------------------------------------------------

      if (
        section &&
        String(section).trim()
      ) {
        filter.section = {
          $regex:
            String(
              section
            ).trim(),
          $options: "i",
        };
      }

      // ------------------------------------------------------
      // QUERY
      // ------------------------------------------------------

      const [
        questions,
        total,
      ] = await Promise.all([
        populateQuestion(
          AuditQuestion.find(
            filter
          )
            .sort({
              order: 1,
              createdAt: -1,
            })
            .skip(skip)
            .limit(limit)
        ).lean(),

        AuditQuestion.countDocuments(
          filter
        ),
      ]);

      const formattedQuestions =
        questions.map(
          formatQuestion
        );

      const totalPages =
        Math.ceil(
          total / limit
        );

      return res.status(200).json({
        success: true,
        data:
          formattedQuestions,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
      });
    } catch (error) {
      console.error(
        "GET AUDIT QUESTIONS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch audit questions",
      });
    }
  };

// ============================================================
// GET SINGLE AUDIT QUESTION
// GET /api/audit-questions/:id
// ============================================================

export const getAuditQuestionById =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit question ID",
        });
      }

      const question =
        await populateQuestion(
          AuditQuestion.findById(
            id
          )
        );

      if (!question) {
        return res.status(404).json({
          success: false,
          message:
            "Audit question not found",
        });
      }

      return res.status(200).json({
        success: true,
        data:
          formatQuestion(
            question
          ),
      });
    } catch (error) {
      console.error(
        "GET AUDIT QUESTION ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch audit question",
      });
    }
  };

// ============================================================
// CREATE AUDIT QUESTION
// POST /api/audit-questions
// ============================================================

export const createAuditQuestion =
  async (req, res) => {
    try {
      const data =
        normalizeQuestionData(
          req.body
        );

      // ------------------------------------------------------
      // VALIDATION
      // ------------------------------------------------------

      const validationErrors =
        await validateQuestionData(
          data
        );

      if (
        validationErrors.length >
        0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Validation failed",
          errors:
            validationErrors,
        });
      }

      // ------------------------------------------------------
      // USER
      // ------------------------------------------------------

      const createdById =
        req.user?._id ||
        req.user?.id;

      if (!createdById) {
        return res.status(401).json({
          success: false,
          message:
            "Authenticated user not found",
        });
      }

      if (
        !isValidObjectId(
          createdById
        )
      ) {
        return res.status(401).json({
          success: false,
          message:
            "Invalid authenticated user ID",
        });
      }

      const user =
        await User.findById(
          createdById
        ).lean();

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      const category =
        await AuditCategory.findById(
          data.categoryId
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      if (
        category.status ===
          "inactive" &&
        data.status ===
          "active"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot create an active question under an inactive category",
        });
      }

      // ------------------------------------------------------
      // DUPLICATE CHECK
      // ------------------------------------------------------

      const duplicate =
        await AuditQuestion.findOne({
          category:
            data.categoryId,
          question:
            data.question,
          isActive: true,
        });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            "A question with the same text already exists in this category",
          data:
            formatQuestion(
              duplicate
            ),
        });
      }

      // ------------------------------------------------------
      // QUESTION NUMBER
      // ------------------------------------------------------

      const questionNumber =
        await generateQuestionNumber();

      // ------------------------------------------------------
      // CREATE METADATA
      // ------------------------------------------------------

      const metadata = {
        ui: {
          placeholder:
            data.placeholder,
          allowNotes:
            data.allowNotes,
        },
      };

      // ------------------------------------------------------
      // CREATE QUESTION
      // ------------------------------------------------------

      const question =
        new AuditQuestion({
          questionNumber,

          category:
            data.categoryId,

          categoryName:
            category.name,

          section:
            data.section,

          question:
            data.question,

          shortQuestion:
            data.question.substring(
              0,
              150
            ),

          description:
            data.description,

          type:
            data.questionType,

          options:
            data.options,

          required:
            data.required,

          scoringEnabled:
            true,

          maxScore:
            data.points,

          passingScore:
            data.points,

          weight: 1,

          helpText:
            data.helpText,

          order:
            data.order,

          isActive:
            data.isActive,

          version: 1,

          createdBy:
            createdById,

          createdByName:
            getUserName(
              user ||
                req.user
            ),

          metadata,
        });

      await question.save();

      // ------------------------------------------------------
      // ADD QUESTION TO CATEGORY
      // ------------------------------------------------------

      await addQuestionToCategory(
        data.categoryId,
        question._id
      );

      // ------------------------------------------------------
      // POPULATE
      // ------------------------------------------------------

      const populatedQuestion =
        await populateQuestion(
          AuditQuestion.findById(
            question._id
          )
        );

      return res.status(201).json({
        success: true,
        message:
          "Audit question created successfully",
        data:
          formatQuestion(
            populatedQuestion
          ),
      });
    } catch (error) {
      console.error(
        "CREATE AUDIT QUESTION ERROR:",
        error
      );

      if (
        error.name ===
        "ValidationError"
      ) {
        const errors =
          Object.values(
            error.errors || {}
          ).map(
            (item) =>
              item.message
          );

        return res.status(400).json({
          success: false,
          message:
            "Audit question validation failed",
          errors,
        });
      }

      if (
        error.code === 11000
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An audit question with this value already exists",
          duplicateFields:
            error.keyValue ||
            {},
        });
      }

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to create audit question",
      });
    }
  };

// ============================================================
// UPDATE AUDIT QUESTION
// PUT /api/audit-questions/:id
// ============================================================

export const updateAuditQuestion =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit question ID",
        });
      }

      // ------------------------------------------------------
      // FIND EXISTING
      // ------------------------------------------------------

      const existingQuestion =
        await AuditQuestion.findById(
          id
        );

      if (!existingQuestion) {
        return res.status(404).json({
          success: false,
          message:
            "Audit question not found",
        });
      }

      // ------------------------------------------------------
      // NORMALIZE
      // ------------------------------------------------------

      const data =
        normalizeQuestionData(
          req.body
        );

      // ------------------------------------------------------
      // VALIDATE
      // ------------------------------------------------------

      const validationErrors =
        await validateQuestionData(
          data
        );

      if (
        validationErrors.length >
        0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Validation failed",
          errors:
            validationErrors,
        });
      }

      // ------------------------------------------------------
      // USER
      // ------------------------------------------------------

      const updatedById =
        req.user?._id ||
        req.user?.id ||
        null;

      const user =
        updatedById &&
        isValidObjectId(
          updatedById
        )
          ? await User.findById(
              updatedById
            ).lean()
          : null;

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      const newCategory =
        await AuditCategory.findById(
          data.categoryId
        );

      if (!newCategory) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      if (
        newCategory.status ===
          "inactive" &&
        data.status ===
          "active"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot make a question active under an inactive category",
        });
      }

      // ------------------------------------------------------
      // OLD CATEGORY
      // ------------------------------------------------------

      const oldCategoryId =
        existingQuestion.category
          ? existingQuestion.category.toString()
          : null;

      const newCategoryId =
        data.categoryId
          ? data.categoryId.toString()
          : null;

      // ------------------------------------------------------
      // DUPLICATE CHECK
      // ------------------------------------------------------

      const duplicate =
        await AuditQuestion.findOne({
          _id: {
            $ne: id,
          },

          category:
            data.categoryId,

          question:
            data.question,

          isActive: true,
        });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            "Another audit question with the same text already exists in this category",
        });
      }

      // ------------------------------------------------------
      // UPDATE FIELDS
      // ------------------------------------------------------

      existingQuestion.category =
        data.categoryId;

      existingQuestion.categoryName =
        newCategory.name;

      existingQuestion.section =
        data.section;

      existingQuestion.question =
        data.question;

      existingQuestion.shortQuestion =
        data.question.substring(
          0,
          150
        );

      existingQuestion.description =
        data.description;

      existingQuestion.type =
        data.questionType;

      existingQuestion.options =
        data.options;

      existingQuestion.required =
        data.required;

      existingQuestion.maxScore =
        data.points;

      existingQuestion.passingScore =
        data.points;

      existingQuestion.helpText =
        data.helpText;

      existingQuestion.order =
        data.order;

      existingQuestion.isActive =
        data.isActive;

      existingQuestion.metadata = {
        ...(existingQuestion.metadata ||
          {}),
        ui: {
          ...(
            existingQuestion
              .metadata?.ui ||
            {}
          ),
          placeholder:
            data.placeholder,
          allowNotes:
            data.allowNotes,
        },
      };

      if (updatedById) {
        existingQuestion.updatedBy =
          updatedById;

        existingQuestion.updatedByName =
          getUserName(
            user ||
              req.user
          );
      }

      existingQuestion.version =
        Number(
          existingQuestion.version ||
            1
        ) + 1;

      await existingQuestion.save();

      // ------------------------------------------------------
      // UPDATE OLD CATEGORY
      // ------------------------------------------------------

      if (
        oldCategoryId &&
        oldCategoryId !==
          newCategoryId
      ) {
        await removeQuestionFromCategory(
          oldCategoryId,
          existingQuestion._id
        );
      }

      // ------------------------------------------------------
      // UPDATE NEW CATEGORY
      // ------------------------------------------------------

      await addQuestionToCategory(
        newCategoryId,
        existingQuestion._id
      );

      // ------------------------------------------------------
      // POPULATE
      // ------------------------------------------------------

      const populatedQuestion =
        await populateQuestion(
          AuditQuestion.findById(
            existingQuestion._id
          )
        );

      return res.status(200).json({
        success: true,
        message:
          "Audit question updated successfully",
        data:
          formatQuestion(
            populatedQuestion
          ),
      });
    } catch (error) {
      console.error(
        "UPDATE AUDIT QUESTION ERROR:",
        error
      );

      if (
        error.name ===
        "ValidationError"
      ) {
        const errors =
          Object.values(
            error.errors || {}
          ).map(
            (item) =>
              item.message
          );

        return res.status(400).json({
          success: false,
          message:
            "Audit question validation failed",
          errors,
        });
      }

      if (
        error.code === 11000
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An audit question with this value already exists",
          duplicateFields:
            error.keyValue ||
            {},
        });
      }

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to update audit question",
      });
    }
  };

// ============================================================
// DELETE AUDIT QUESTION
// DELETE /api/audit-questions/:id
// ============================================================
//
// Soft delete.
// Existing audit snapshots remain safe.
// ============================================================

export const deleteAuditQuestion =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit question ID",
        });
      }

      const question =
        await AuditQuestion.findById(
          id
        );

      if (!question) {
        return res.status(404).json({
          success: false,
          message:
            "Audit question not found",
        });
      }

      const categoryId =
        question.category
          ? question.category.toString()
          : null;

      // ------------------------------------------------------
      // SOFT DELETE
      // ------------------------------------------------------

      question.isActive =
        false;

      // ------------------------------------------------------
      // UPDATED BY
      // ------------------------------------------------------

      const updatedById =
        req.user?._id ||
        req.user?.id ||
        null;

      if (
        updatedById &&
        isValidObjectId(
          updatedById
        )
      ) {
        const user =
          await User.findById(
            updatedById
          ).lean();

        question.updatedBy =
          updatedById;

        question.updatedByName =
          getUserName(
            user ||
              req.user
          );
      }

      await question.save();

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      if (categoryId) {
        await removeQuestionFromCategory(
          categoryId,
          question._id
        );
      }

      return res.status(200).json({
        success: true,
        message:
          "Audit question deleted successfully",
        data: {
          id,
          status:
            "inactive",
        },
      });
    } catch (error) {
      console.error(
        "DELETE AUDIT QUESTION ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to delete audit question",
      });
    }
  };

// ============================================================
// RESTORE AUDIT QUESTION
// PATCH /api/audit-questions/:id/restore
// ============================================================

export const restoreAuditQuestion =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit question ID",
        });
      }

      const question =
        await AuditQuestion.findById(
          id
        );

      if (!question) {
        return res.status(404).json({
          success: false,
          message:
            "Audit question not found",
        });
      }

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      const categoryId =
        question.category
          ? question.category.toString()
          : null;

      if (!categoryId) {
        return res.status(400).json({
          success: false,
          message:
            "Question does not have a valid category",
        });
      }

      const category =
        await AuditCategory.findById(
          categoryId
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      if (
        category.status ===
        "inactive"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot restore question because its category is inactive",
        });
      }

      // ------------------------------------------------------
      // DUPLICATE
      // ------------------------------------------------------

      const duplicate =
        await AuditQuestion.findOne({
          _id: {
            $ne: id,
          },

          category:
            categoryId,

          question:
            question.question,

          isActive: true,
        });

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            "An active question with the same text already exists",
        });
      }

      // ------------------------------------------------------
      // RESTORE
      // ------------------------------------------------------

      question.isActive =
        true;

      const updatedById =
        req.user?._id ||
        req.user?.id ||
        null;

      if (
        updatedById &&
        isValidObjectId(
          updatedById
        )
      ) {
        const user =
          await User.findById(
            updatedById
          ).lean();

        question.updatedBy =
          updatedById;

        question.updatedByName =
          getUserName(
            user ||
              req.user
          );
      }

      await question.save();

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      await addQuestionToCategory(
        categoryId,
        question._id
      );

      // ------------------------------------------------------
      // POPULATE
      // ------------------------------------------------------

      const populatedQuestion =
        await populateQuestion(
          AuditQuestion.findById(
            question._id
          )
        );

      return res.status(200).json({
        success: true,
        message:
          "Audit question restored successfully",
        data:
          formatQuestion(
            populatedQuestion
          ),
      });
    } catch (error) {
      console.error(
        "RESTORE AUDIT QUESTION ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to restore audit question",
      });
    }
  };

// ============================================================
// TOGGLE AUDIT QUESTION STATUS
// PATCH /api/audit-questions/:id/status
// ============================================================

export const toggleAuditQuestionStatus =
  async (req, res) => {
    try {
      const { id } =
        req.params;

      if (
        !isValidObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit question ID",
        });
      }

      const question =
        await AuditQuestion.findById(
          id
        );

      if (!question) {
        return res.status(404).json({
          success: false,
          message:
            "Audit question not found",
        });
      }

      const newStatus =
        question.isActive
          ? "inactive"
          : "active";

      // ------------------------------------------------------
      // ACTIVATING
      // ------------------------------------------------------

      if (
        newStatus ===
          "active" &&
        question.category
      ) {
        const category =
          await AuditCategory.findById(
            question.category
          );

        if (!category) {
          return res.status(404).json({
            success: false,
            message:
              "Audit category not found",
          });
        }

        if (
          category.status ===
          "inactive"
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Cannot activate question because its category is inactive",
          });
        }

        // Check duplicate
        const duplicate =
          await AuditQuestion.findOne({
            _id: {
              $ne: id,
            },

            category:
              question.category,

            question:
              question.question,

            isActive: true,
          });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message:
              "An active question with the same text already exists",
          });
        }
      }

      // ------------------------------------------------------
      // UPDATE
      // ------------------------------------------------------

      question.isActive =
        newStatus === "active";

      const updatedById =
        req.user?._id ||
        req.user?.id ||
        null;

      if (
        updatedById &&
        isValidObjectId(
          updatedById
        )
      ) {
        const user =
          await User.findById(
            updatedById
          ).lean();

        question.updatedBy =
          updatedById;

        question.updatedByName =
          getUserName(
            user ||
              req.user
          );
      }

      await question.save();

      // ------------------------------------------------------
      // CATEGORY
      // ------------------------------------------------------

      const categoryId =
        question.category
          ? question.category.toString()
          : null;

      if (categoryId) {
        if (
          newStatus ===
          "active"
        ) {
          await addQuestionToCategory(
            categoryId,
            question._id
          );
        } else {
          await removeQuestionFromCategory(
            categoryId,
            question._id
          );
        }
      }

      return res.status(200).json({
        success: true,
        message:
          `Audit question ${
            newStatus ===
            "active"
              ? "activated"
              : "deactivated"
          } successfully`,
        data: {
          id,
          status:
            newStatus,
          isActive:
            newStatus ===
            "active",
        },
      });
    } catch (error) {
      console.error(
        "TOGGLE AUDIT QUESTION STATUS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to update audit question status",
      });
    }
  };

// ============================================================
// GET QUESTIONS BY CATEGORY
// GET /api/audit-questions/category/:categoryId
// ============================================================

export const getQuestionsByCategory =
  async (req, res) => {
    try {
      const {
        categoryId,
      } = req.params;

      if (
        !isValidObjectId(
          categoryId
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid category ID",
        });
      }

      const category =
        await AuditCategory.findById(
          categoryId
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      const questions =
        await populateQuestion(
          AuditQuestion.find({
            category:
              categoryId,
            isActive: true,
          })
            .sort({
              order: 1,
              createdAt: 1,
            })
        ).lean();

      return res.status(200).json({
        success: true,

        data:
          questions.map(
            formatQuestion
          ),

        category: {
          id: getId(
            category
          ),

          _id:
            category._id,

          name:
            category.name,

          code:
            category.code,

          description:
            category.description,

          status:
            category.status,

          questionCount:
            category.questionCount ||
            0,
        },

        total:
          questions.length,
      });
    } catch (error) {
      console.error(
        "GET QUESTIONS BY CATEGORY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch category questions",
      });
    }
  };

// ============================================================
// REORDER QUESTIONS
// PATCH /api/audit-questions/reorder
// ============================================================
//
// Expected:
// {
//   questions: [
//     { id: "...", order: 1 },
//     { id: "...", order: 2 }
//   ]
// }
// ============================================================

export const reorderAuditQuestions =
  async (req, res) => {
    try {
      const {
        questions,
      } = req.body;

      if (
        !Array.isArray(
          questions
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "questions must be an array",
        });
      }

      if (
        questions.length ===
        0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "At least one question is required",
        });
      }

      const operations =
        [];

      for (
        const item of questions
      ) {
        if (!item?.id) {
          continue;
        }

        if (
          !isValidObjectId(
            item.id
          )
        ) {
          continue;
        }

        const order =
          Number(
            item.order
          );

        if (
          !Number.isFinite(
            order
          ) ||
          order < 0
        ) {
          continue;
        }

        operations.push({
          updateOne: {
            filter: {
              _id: item.id,
            },

            update: {
              $set: {
                order,
              },
            },
          },
        });
      }

      if (
        operations.length ===
        0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "No valid question orders were provided",
        });
      }

      await AuditQuestion.bulkWrite(
        operations
      );

      return res.status(200).json({
        success: true,
        message:
          "Audit questions reordered successfully",
      });
    } catch (error) {
      console.error(
        "REORDER AUDIT QUESTIONS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to reorder audit questions",
      });
    }
  };

// ============================================================
// GET QUESTION STATISTICS
// GET /api/audit-questions/stats
// ============================================================

export const getAuditQuestionStats =
  async (req, res) => {
    try {
      const [
        total,
        active,
        inactive,
        required,
        optional,
      ] = await Promise.all([
        AuditQuestion.countDocuments(
          {}
        ),

        AuditQuestion.countDocuments(
          {
            isActive: true,
          }
        ),

        AuditQuestion.countDocuments(
          {
            isActive: false,
          }
        ),

        AuditQuestion.countDocuments(
          {
            required: true,
            isActive: true,
          }
        ),

        AuditQuestion.countDocuments(
          {
            required: false,
            isActive: true,
          }
        ),
      ]);

      // ------------------------------------------------------
      // BY TYPE
      // ------------------------------------------------------

      const byType =
        await AuditQuestion.aggregate([
          {
            $group: {
              _id: "$type",

              count: {
                $sum: 1,
              },
            },
          },

          {
            $sort: {
              count: -1,
            },
          },
        ]);

      // ------------------------------------------------------
      // BY CATEGORY
      // ------------------------------------------------------

      const byCategory =
        await AuditQuestion.aggregate([
          {
            $group: {
              _id: "$category",

              count: {
                $sum: 1,
              },
            },
          },

          {
            $lookup: {
              from:
                "auditcategories",

              localField:
                "_id",

              foreignField:
                "_id",

              as: "category",
            },
          },

          {
            $unwind: {
              path:
                "$category",

              preserveNullAndEmptyArrays:
                true,
            },
          },

          {
            $project: {
              _id: 1,

              count: 1,

              categoryName:
                "$category.name",

              categoryCode:
                "$category.code",
            },
          },

          {
            $sort: {
              count: -1,
            },
          },
        ]);

      return res.status(200).json({
        success: true,

        data: {
          total,
          active,
          inactive,
          required,
          optional,
          byType,
          byCategory,
        },
      });
    } catch (error) {
      console.error(
        "GET AUDIT QUESTION STATS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch audit question statistics",
      });
    }
  };

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default {
  getAuditQuestions,
  getAuditQuestionById,
  createAuditQuestion,
  updateAuditQuestion,
  deleteAuditQuestion,
  restoreAuditQuestion,
  toggleAuditQuestionStatus,
  getQuestionsByCategory,
  reorderAuditQuestions,
  getAuditQuestionStats,
};