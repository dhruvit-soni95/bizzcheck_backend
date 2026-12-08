// ============================================================
// AUDIT CATEGORY CONTROLLER
// backend/src/controllers/auditCategoryController.js
// ============================================================

import mongoose from "mongoose";

import AuditCategory from "../models/AuditCategory.js";
import AuditQuestion from "../models/AuditQuestion.js";
import User from "../models/User.js";

// ============================================================
// HELPERS
// ============================================================

const isValidObjectId = (id) => {
  return Boolean(
    id &&
      mongoose.Types.ObjectId.isValid(id)
  );
};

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

  const fullName =
    `${user.firstName || ""} ${
      user.lastName || ""
    }`.trim();

  return (
    fullName ||
    user.email ||
    "System"
  );
};

const normalizeStatus = (value) => {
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

  if (
    normalized === "active" ||
    normalized === "inactive"
  ) {
    return normalized;
  }

  return null;
};

const normalizeCode = (value) => {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
};

const formatCategory = (category) => {
  if (!category) {
    return null;
  }

  const obj =
    typeof category.toObject === "function"
      ? category.toObject({
          virtuals: true,
        })
      : {
          ...category,
        };

  return {
    ...obj,

    id: getId(obj),
    _id: obj._id,

    name: obj.name || "",

    code: obj.code || "",

    description:
      obj.description || "",

    status:
      obj.status ||
      (
        obj.isActive === false
          ? "inactive"
          : "active"
      ),

    auditCount:
      Number(obj.auditCount || 0),

    questionCount:
      Number(obj.questionCount || 0),

    defaultDurationDays:
      Number(
        obj.defaultDurationDays || 1
      ),

    passingScore:
      Number(
        obj.passingScore ??
          obj.passingPercentage ??
          70
      ),

    order:
      Number(obj.order || 0),

    color:
      obj.color || "",
  };
};

// ============================================================
// GET ALL CATEGORIES
// GET /api/audit-categories
// ============================================================

export const getAuditCategories = async (
  req,
  res
) => {
  try {
    let {
      page = 1,
      limit = 10,
      search = "",
      status = "",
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
      (page - 1) * limit;

    const filter = {};

    // --------------------------------------------------------
    // SEARCH
    // --------------------------------------------------------

    if (
      search &&
      String(search).trim()
    ) {
      const searchText =
        String(search).trim();

      filter.$or = [
        {
          name: {
            $regex: searchText,
            $options: "i",
          },
        },
        {
          code: {
            $regex: searchText,
            $options: "i",
          },
        },
        {
          description: {
            $regex: searchText,
            $options: "i",
          },
        },
      ];
    }

    // --------------------------------------------------------
    // STATUS
    // --------------------------------------------------------

    if (status) {
      const normalizedStatus =
        normalizeStatus(status);

      if (!normalizedStatus) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid status. Allowed values: active, inactive",
        });
      }

      filter.status =
        normalizedStatus;
    }

    // --------------------------------------------------------
    // QUERY
    // --------------------------------------------------------

    const [
      categories,
      total,
    ] = await Promise.all([
      AuditCategory.find(filter)
        .sort({
          order: 1,
          createdAt: -1,
        })
        .skip(skip)
        .limit(limit)
        .lean(),

      AuditCategory.countDocuments(
        filter
      ),
    ]);

    // --------------------------------------------------------
    // ENSURE QUESTION COUNTS
    // --------------------------------------------------------

    const formatted =
      await Promise.all(
        categories.map(
          async (category) => {
            let questionCount =
              Number(
                category.questionCount ||
                  0
              );

            try {
              questionCount =
                await AuditQuestion.countDocuments(
                  {
                    category:
                      category._id,
                    isActive: true,
                  }
                );
            } catch {
              // Keep stored count
            }

            return formatCategory({
              ...category,
              questionCount,
            });
          }
        )
      );

    const totalPages =
      Math.ceil(
        total / limit
      );

    return res.status(200).json({
      success: true,
      data: formatted,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        pages: totalPages,
      },
    });
  } catch (error) {
    console.error(
      "GET AUDIT CATEGORIES ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        "Failed to fetch audit categories",
    });
  }
};

// ============================================================
// GET SINGLE CATEGORY
// GET /api/audit-categories/:id
// ============================================================

export const getAuditCategoryById =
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
            "Invalid audit category ID",
        });
      }

      const category =
        await AuditCategory.findById(
          id
        ).lean();

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      const questionCount =
        await AuditQuestion.countDocuments(
          {
            category: id,
            isActive: true,
          }
        );

      return res.status(200).json({
        success: true,
        data: formatCategory({
          ...category,
          questionCount,
        }),
      });
    } catch (error) {
      console.error(
        "GET AUDIT CATEGORY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch audit category",
      });
    }
  };

// ============================================================
// CREATE CATEGORY
// POST /api/audit-categories
// ============================================================

export const createAuditCategory =
  async (req, res) => {
    try {
      const {
        name,
        description = "",
        status = "active",
        defaultDurationDays = 7,
        passingScore = 70,
        order = 0,
        color = "#06863B",
      } = req.body;

      const categoryName =
        String(name || "").trim();

      if (!categoryName) {
        return res.status(400).json({
          success: false,
          message:
            "Category name is required",
        });
      }

      const normalizedStatus =
        normalizeStatus(status);

      if (!normalizedStatus) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid status",
        });
      }

      const code =
        normalizeCode(
          req.body.code ||
            categoryName
        );

      if (!code) {
        return res.status(400).json({
          success: false,
          message:
            "Category code is required",
        });
      }

      // ------------------------------------------------------
      // DUPLICATE NAME
      // ------------------------------------------------------

      const existingName =
        await AuditCategory.findOne({
          name: {
            $regex:
              `^${categoryName.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
              )}$`,
            $options: "i",
          },
        });

      if (existingName) {
        return res.status(409).json({
          success: false,
          message:
            "An audit category with this name already exists",
        });
      }

      // ------------------------------------------------------
      // DUPLICATE CODE
      // ------------------------------------------------------

      const existingCode =
        await AuditCategory.findOne({
          code,
        });

      if (existingCode) {
        return res.status(409).json({
          success: false,
          message:
            "An audit category with this code already exists",
        });
      }

      // ------------------------------------------------------
      // USER
      // ------------------------------------------------------

      const createdById =
        req.user?._id ||
        req.user?.id ||
        null;

      let createdByName = "";

      if (
        createdById &&
        isValidObjectId(
          createdById
        )
      ) {
        const user =
          await User.findById(
            createdById
          ).lean();

        createdByName =
          getUserName(
            user ||
              req.user
          );
      }

      // ------------------------------------------------------
      // CREATE
      // ------------------------------------------------------

      const category =
        new AuditCategory({
          name:
            categoryName,

          code,

          description:
            String(
              description || ""
            ).trim(),

          status:
            normalizedStatus,

          defaultDurationDays:
            Number(
              defaultDurationDays
            ) || 7,

          passingScore:
            Number(
              passingScore
            ) || 70,

          order:
            Number(order) || 0,

          color:
            String(
              color || ""
            ).trim(),

          auditCount: 0,

          questionCount: 0,

          ...(createdById &&
          isValidObjectId(
            createdById
          )
            ? {
                createdBy:
                  createdById,
                createdByName,
              }
            : {}),
        });

      await category.save();

      return res.status(201).json({
        success: true,
        message:
          "Audit category created successfully",
        data:
          formatCategory(
            category
          ),
      });
    } catch (error) {
      console.error(
        "CREATE AUDIT CATEGORY ERROR:",
        error
      );

      if (
        error.name ===
        "ValidationError"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Audit category validation failed",
          errors:
            Object.values(
              error.errors || {}
            ).map(
              (item) =>
                item.message
            ),
        });
      }

      if (
        error.code === 11000
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An audit category with this value already exists",
          duplicateFields:
            error.keyValue || {},
        });
      }

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to create audit category",
      });
    }
  };

// ============================================================
// UPDATE CATEGORY
// PUT /api/audit-categories/:id
// ============================================================

export const updateAuditCategory =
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
            "Invalid audit category ID",
        });
      }

      const category =
        await AuditCategory.findById(
          id
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      const {
        name,
        description,
        status,
        defaultDurationDays,
        passingScore,
        order,
        color,
      } = req.body;

      if (
        name !== undefined
      ) {
        const categoryName =
          String(name).trim();

        if (!categoryName) {
          return res.status(400).json({
            success: false,
            message:
              "Category name is required",
          });
        }

        const duplicate =
          await AuditCategory.findOne({
            _id: {
              $ne: id,
            },
            name: {
              $regex:
                `^${categoryName.replace(
                  /[.*+?^${}()|[\]\\]/g,
                  "\\$&"
                )}$`,
              $options: "i",
            },
          });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message:
              "Another category with this name already exists",
          });
        }

        category.name =
          categoryName;
      }

      if (
        req.body.code !==
        undefined
      ) {
        const code =
          normalizeCode(
            req.body.code
          );

        const duplicate =
          await AuditCategory.findOne({
            _id: {
              $ne: id,
            },
            code,
          });

        if (duplicate) {
          return res.status(409).json({
            success: false,
            message:
              "Another category with this code already exists",
          });
        }

        category.code =
          code;
      }

      if (
        description !==
        undefined
      ) {
        category.description =
          String(
            description || ""
          ).trim();
      }

      if (
        status !==
        undefined
      ) {
        const normalizedStatus =
          normalizeStatus(
            status
          );

        if (!normalizedStatus) {
          return res.status(400).json({
            success: false,
            message:
              "Invalid status",
          });
        }

        category.status =
          normalizedStatus;
      }

      if (
        defaultDurationDays !==
        undefined
      ) {
        category.defaultDurationDays =
          Number(
            defaultDurationDays
          );
      }

      if (
        passingScore !==
        undefined
      ) {
        category.passingScore =
          Number(
            passingScore
          );
      }

      if (
        order !==
        undefined
      ) {
        category.order =
          Number(order);
      }

      if (
        color !==
        undefined
      ) {
        category.color =
          String(
            color || ""
          ).trim();
      }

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

        category.updatedBy =
          updatedById;

        category.updatedByName =
          getUserName(
            user ||
              req.user
          );
      }

      await category.save();

      return res.status(200).json({
        success: true,
        message:
          "Audit category updated successfully",
        data:
          formatCategory(
            category
          ),
      });
    } catch (error) {
      console.error(
        "UPDATE AUDIT CATEGORY ERROR:",
        error
      );

      if (
        error.name ===
        "ValidationError"
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Audit category validation failed",
          errors:
            Object.values(
              error.errors || {}
            ).map(
              (item) =>
                item.message
            ),
        });
      }

      if (
        error.code === 11000
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An audit category with this value already exists",
          duplicateFields:
            error.keyValue || {},
        });
      }

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to update audit category",
      });
    }
  };

// ============================================================
// DELETE CATEGORY
// DELETE /api/audit-categories/:id
// ============================================================

export const deleteAuditCategory =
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
            "Invalid audit category ID",
        });
      }

      const category =
        await AuditCategory.findById(
          id
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      const questionCount =
        await AuditQuestion.countDocuments(
          {
            category: id,
            isActive: true,
          }
        );

      if (questionCount > 0) {
        return res.status(400).json({
          success: false,
          message:
            "Cannot delete a category that contains active questions. Deactivate or move the questions first.",
          questionCount,
        });
      }

      category.status =
        "inactive";

      if (
        "isActive" in
        category
      ) {
        category.isActive =
          false;
      }

      await category.save();

      return res.status(200).json({
        success: true,
        message:
          "Audit category deleted successfully",
        data: {
          id,
          status:
            "inactive",
        },
      });
    } catch (error) {
      console.error(
        "DELETE AUDIT CATEGORY ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to delete audit category",
      });
    }
  };

// ============================================================
// TOGGLE STATUS
// PATCH /api/audit-categories/:id/status
// ============================================================

export const toggleAuditCategoryStatus =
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
            "Invalid audit category ID",
        });
      }

      const category =
        await AuditCategory.findById(
          id
        );

      if (!category) {
        return res.status(404).json({
          success: false,
          message:
            "Audit category not found",
        });
      }

      const newStatus =
        category.status ===
        "active"
          ? "inactive"
          : "active";

      if (
        newStatus ===
        "inactive"
      ) {
        const questionCount =
          await AuditQuestion.countDocuments(
            {
              category: id,
              isActive: true,
            }
          );

        // We allow deactivation.
        // Questions will remain in DB but cannot
        // be activated independently.
        if (
          questionCount > 0
        ) {
          await AuditQuestion.updateMany(
            {
              category: id,
              isActive: true,
            },
            {
              $set: {
                isActive: false,
              },
            }
          );
        }
      }

      category.status =
        newStatus;

      if (
        "isActive" in
        category
      ) {
        category.isActive =
          newStatus ===
          "active";
      }

      await category.save();

      return res.status(200).json({
        success: true,
        message:
          `Audit category ${
            newStatus ===
            "active"
              ? "activated"
              : "deactivated"
          } successfully`,
        data:
          formatCategory(
            category
          ),
      });
    } catch (error) {
      console.error(
        "TOGGLE AUDIT CATEGORY STATUS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to update audit category status",
      });
    }
  };

// ============================================================
// GET CATEGORY STATISTICS
// GET /api/audit-categories/stats
// ============================================================

export const getAuditCategoryStats =
  async (req, res) => {
    try {
      const [
        total,
        active,
        inactive,
      ] = await Promise.all([
        AuditCategory.countDocuments(
          {}
        ),

        AuditCategory.countDocuments(
          {
            status:
              "active",
          }
        ),

        AuditCategory.countDocuments(
          {
            status:
              "inactive",
          }
        ),
      ]);

      return res.status(200).json({
        success: true,
        data: {
          total,
          active,
          inactive,
        },
      });
    } catch (error) {
      console.error(
        "GET AUDIT CATEGORY STATS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          error.message ||
          "Failed to fetch audit category statistics",
      });
    }
  };

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default {
  getAuditCategories,
  getAuditCategoryById,
  createAuditCategory,
  updateAuditCategory,
  deleteAuditCategory,
  toggleAuditCategoryStatus,
  getAuditCategoryStats,
};