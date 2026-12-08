// Backend/src/controllers/userController.js

import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import User from "../models/User.js";

/*
|--------------------------------------------------------------------------
| HELPERS
|--------------------------------------------------------------------------
*/

/**
 * Convert a Mongoose user document into a safe response object.
 *
 * User.toSafeObject() is implemented in User.js.
 * This helper also protects the controller if a plain object
 * is returned somewhere.
 */
const safeUser = (user) => {
  if (!user) {
    return null;
  }

  if (typeof user.toSafeObject === "function") {
    return user.toSafeObject();
  }

  const object = user.toObject
    ? user.toObject()
    : { ...user };

  delete object.password;
  delete object.passwordResetToken;
  delete object.passwordResetExpires;
  delete object.failedLoginAttempts;
  delete object.lockedUntil;
  delete object.lastLoginIp;

  return object;
};

/**
 * Check whether a MongoDB ID is valid.
 */
const isValidObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};

/**
 * Normalize email.
 */
const normalizeEmail = (email) => {
  return String(email || "")
    .trim()
    .toLowerCase();
};

/**
 * Get current authenticated user's role.
 */
const getCurrentUserRole = (req) => {
  return req.user?.role;
};

/**
 * Check SuperAdmin.
 */
const isSuperAdmin = (req) => {
  return getCurrentUserRole(req) === "superadmin";
};

/**
 * Check Admin.
 */
const isAdmin = (req) => {
  return getCurrentUserRole(req) === "admin";
};

/**
 * Get authenticated user's ID.
 */
const getCurrentUserId = (req) => {
  return req.user?._id || req.user?.id || null;
};

/**
 * Get user's display name.
 */
const getUserName = (user) => {
  if (!user) {
    return "User";
  }

  if (user.fullName) {
    return user.fullName;
  }

  return (
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    "User"
  );
};

/**
 * Check whether target user is SuperAdmin.
 *
 * Normal user-management endpoints never modify
 * or delete SuperAdmin accounts.
 */
const isTargetSuperAdmin = (user) => {
  return user?.role === "superadmin";
};

/**
 * Admins can manage Auditors only.
 */
const adminCanManageTarget = (targetUser) => {
  return targetUser?.role === "auditor";
};

/**
 * SuperAdmin can manage Admin and Auditor accounts,
 * but not another SuperAdmin.
 */
const superAdminCanManageTarget = (targetUser) => {
  return (
    targetUser &&
    targetUser.role !== "superadmin"
  );
};

/**
 * Validate password strength.
 */
const validatePassword = (password) => {
  if (!password) {
    return "Password is required.";
  }

  if (password.length < 8) {
    return "Password must contain at least 8 characters.";
  }

  if (!/[A-Z]/.test(password)) {
    return "Password must contain at least one uppercase letter.";
  }

  if (!/[a-z]/.test(password)) {
    return "Password must contain at least one lowercase letter.";
  }

  if (!/\d/.test(password)) {
    return "Password must contain at least one number.";
  }

  return null;
};

/*
|--------------------------------------------------------------------------
| GET USERS
|--------------------------------------------------------------------------
| GET /api/users
|--------------------------------------------------------------------------
*/

export const getUsers = async (req, res, next) => {
  try {
    const currentRole = getCurrentUserRole(req);

    const {
      role,
      status,
      search,
      page = 1,
      limit = 10,
    } = req.query;

    /*
     * --------------------------------------------------------------
     * PAGINATION
     * --------------------------------------------------------------
     */

    const parsedPage = Math.max(
      Number(page) || 1,
      1
    );

    const parsedLimit = Math.min(
      Math.max(Number(limit) || 10, 1),
      100
    );

    const skip =
      (parsedPage - 1) * parsedLimit;

    /*
     * --------------------------------------------------------------
     * BASE FILTER
     * --------------------------------------------------------------
     */

    const filter = {
      isDeleted: false,
    };

    /*
     * --------------------------------------------------------------
     * ROLE ACCESS
     * --------------------------------------------------------------
     *
     * SuperAdmin:
     *   Admin + Auditor
     *
     * Admin:
     *   Auditor only
     *
     */

    if (currentRole === "superadmin") {
      const requestedRole = String(role || "")
        .trim()
        .toLowerCase();

      /*
       * SuperAdmin accounts are intentionally excluded
       * from normal user management.
       */
      if (requestedRole === "superadmin") {
        return res.status(200).json({
          success: true,
          message: "Users fetched successfully.",
          data: [],
          pagination: {
            page: parsedPage,
            limit: parsedLimit,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: parsedPage > 1,
          },
        });
      }

      if (
        requestedRole === "admin" ||
        requestedRole === "auditor" ||
        requestedRole === "user"
      ) {
        filter.role = requestedRole;
      } else {
        filter.role = {
          $in: ["admin", "auditor", "user"],
        };
      }
    } else if (currentRole === "admin") {
      /*
       * Admin can only see Auditors.
       */
      filter.role = "auditor";
    } else {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view users.",
      });
    }

    /*
     * --------------------------------------------------------------
     * STATUS FILTER
     * --------------------------------------------------------------
     */

    const normalizedStatus = String(status || "")
      .trim()
      .toLowerCase();

    if (
      ["active", "inactive", "blocked"].includes(
        normalizedStatus
      )
    ) {
      filter.status = normalizedStatus;
    }

    /*
     * --------------------------------------------------------------
     * SEARCH
     * --------------------------------------------------------------
     */

    if (search && String(search).trim()) {
      const searchValue = String(search).trim();

      const escapedSearch = searchValue.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      const regex = new RegExp(
        escapedSearch,
        "i"
      );

      filter.$or = [
        {
          firstName: regex,
        },
        {
          lastName: regex,
        },
        {
          email: regex,
        },
        {
          phone: regex,
        },
        {
          alternatePhone: regex,
        },
        {
          auditorId: regex,
        },
        {
          designation: regex,
        },
        {
          specialization: regex,
        },
      ];
    }

    /*
     * --------------------------------------------------------------
     * QUERY
     * --------------------------------------------------------------
     */

    const [users, total] = await Promise.all([
      User.find(filter)
        .sort({
          createdAt: -1,
        })
        .skip(skip)
        .limit(parsedLimit),

      User.countDocuments(filter),
    ]);

    const totalPages =
      total === 0
        ? 0
        : Math.ceil(
            total / parsedLimit
          );

    return res.status(200).json({
      success: true,
      message: "Users fetched successfully.",
      data: users.map(safeUser),

      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        totalPages,
        hasNextPage:
          parsedPage < totalPages,
        hasPreviousPage:
          parsedPage > 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/*
|--------------------------------------------------------------------------
| GET USER BY ID
|--------------------------------------------------------------------------
| GET /api/users/:id
|--------------------------------------------------------------------------
*/

export const getUserById = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findOne({
      _id: id,
      isDeleted: false,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const currentRole =
      getCurrentUserRole(req);

    /*
     * --------------------------------------------------------------
     * ACCESS CONTROL
     * --------------------------------------------------------------
     */

    if (currentRole === "admin") {
      if (!adminCanManageTarget(user)) {
        return res.status(403).json({
          success: false,
          message:
            "Admins can only access Auditor accounts.",
        });
      }
    }

    if (currentRole === "superadmin") {
      if (!superAdminCanManageTarget(user)) {
        return res.status(403).json({
          success: false,
          message:
            "SuperAdmin accounts cannot be managed here.",
        });
      }
    }

    if (
      currentRole !== "superadmin" &&
      currentRole !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to access users.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User fetched successfully.",
      data: safeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

/*
|--------------------------------------------------------------------------
| CREATE USER
|--------------------------------------------------------------------------
| POST /api/users
|--------------------------------------------------------------------------
|
| SuperAdmin:
|   - Admin
|   - Auditor
|
| Admin:
|   - Auditor
|
| Auditor:
|   - Not allowed
|
|--------------------------------------------------------------------------
*/

export const createUser = async (
  req,
  res,
  next
) => {
  try {
    const currentRole =
      getCurrentUserRole(req);

    /*
     * --------------------------------------------------------------
     * AUTHORIZATION
     * --------------------------------------------------------------
     */

    if (
      currentRole !== "superadmin" &&
      currentRole !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to create users.",
      });
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      alternatePhone,
      password,
      role,
      status,
      profilePhoto,

      /*
       * Auditor-specific fields
       */
      auditorId,
      designation,
      specialization,
      certification,
      experience,
      bio,
      location,
    } = req.body;

    /*
     * --------------------------------------------------------------
     * ROLE VALIDATION
     * --------------------------------------------------------------
     */
    const requestedRole = String(role || "")
      .trim()
      .toLowerCase();

    if (!["admin", "auditor"].includes(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: "Only Admin and Auditor accounts can be created.",
      });
    }

    if (currentRole === "admin" && requestedRole !== "auditor") {
      return res.status(403).json({
        success: false,
        message: "Admins can only create Auditor accounts.",
      });
    }

    const cleanFirstName = String(firstName || "").trim();
    const cleanLastName = String(lastName || "").trim();
    const normalizedEmail = normalizeEmail(email);
    const hasEmail = Boolean(normalizedEmail);

    // Admin accounts need complete login details. Auditor profiles can
    // be created first and completed later from the edit screen.
    if (requestedRole === "admin") {
      if (!cleanFirstName || !cleanLastName || !hasEmail || !password) {
        return res.status(400).json({
          success: false,
          message: "First name, last name, email and password are required for Admin accounts.",
        });
      }
    }

    if (cleanFirstName && cleanFirstName.length < 2) {
      return res.status(400).json({ success: false, message: "First name must contain at least 2 characters." });
    }
    if (cleanLastName && cleanLastName.length < 2) {
      return res.status(400).json({ success: false, message: "Last name must contain at least 2 characters." });
    }

    if (hasEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid email address.",
        });
      }
    }

    if (password) {
      const passwordError = validatePassword(password);
      if (passwordError) {
        return res.status(400).json({
          success: false,
          message: passwordError,
        });
      }
    }

    /*
     * --------------------------------------------------------------
     * CURRENT USER
     * --------------------------------------------------------------
     */

    const currentUserId =
      getCurrentUserId(req);

    if (!currentUserId) {
      return res.status(401).json({
        success: false,
        message:
          "Authenticated user could not be identified.",
      });
    }

    /*
     * --------------------------------------------------------------
     * EMAIL DUPLICATE CHECK
     * --------------------------------------------------------------
     */

    if (hasEmail) {
      const existingUser = await User.findOne({
        email: normalizedEmail,
        isDeleted: { $ne: true },
      }).select("_id");

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists.",
        });
      }
    }

    /*
     * --------------------------------------------------------------
     * AUDITOR ID
     * --------------------------------------------------------------
     *
     * auditorId is unique + sparse in User.js.
     */

    let normalizedAuditorId;

    if (requestedRole === "auditor") {
      const suppliedAuditorId = String(
        auditorId ?? ""
      ).trim();

      if (suppliedAuditorId) {
        normalizedAuditorId = suppliedAuditorId
          .toUpperCase();

        const existingAuditor =
          await User.findOne({
            auditorId: normalizedAuditorId,
          });

        if (existingAuditor) {
          return res.status(409).json({
            success: false,
            message:
              "This Auditor ID is already in use. Please use a different Auditor ID or leave it blank to generate one automatically.",
          });
        }
      } else {
        // Generate a unique Auditor ID when the form leaves it blank.
        // The unique index in User.js remains the final protection.
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const candidate = `AUD-${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
          const exists = await User.exists({
            auditorId: candidate,
          });

          if (!exists) {
            normalizedAuditorId = candidate;
            break;
          }
        }

        if (!normalizedAuditorId) {
          return res.status(500).json({
            success: false,
            message: "Unable to generate a unique Auditor ID. Please try again.",
          });
        }
      }
    }

    /*
     * --------------------------------------------------------------
     * STATUS
     * --------------------------------------------------------------
     */

    const normalizedStatus = String(
      status || "active"
    )
      .trim()
      .toLowerCase();

    if (
      ![
        "active",
        "inactive",
        "blocked",
      ].includes(normalizedStatus)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid account status.",
      });
    }

    /*
     * --------------------------------------------------------------
     * CREATE DATA
     * --------------------------------------------------------------
     */

    const userData = {
      firstName: cleanFirstName,
      lastName: cleanLastName,

      ...(hasEmail ? { email: normalizedEmail } : {}),

      phone:
        phone !== undefined
          ? String(phone).trim()
          : "",

      alternatePhone:
        alternatePhone !== undefined
          ? String(alternatePhone).trim()
          : "",

      // A random credential is generated when an auditor is created
      // without a password. It is never returned to the client.
      password: password || randomBytes(32).toString("base64url"),

      role: requestedRole,

      status: hasEmail && password ? normalizedStatus : "inactive",

      profilePhoto:
        profilePhoto !== undefined
          ? String(profilePhoto).trim()
          : "",

      createdBy: currentUserId,

      /*
       * New internal accounts should change their
       * initial password after first login.
       */
      mustChangePassword: true,

      isDeleted: false,
    };

    /*
     * --------------------------------------------------------------
     * AUDITOR FIELDS
     * --------------------------------------------------------------
     */

    if (requestedRole === "auditor") {
      if (normalizedAuditorId) {
        userData.auditorId =
          normalizedAuditorId;
      }

      if (
        designation !== undefined
      ) {
        userData.designation =
          String(designation).trim();
      }

      if (
        specialization !== undefined
      ) {
        userData.specialization =
          String(
            specialization
          ).trim();
      }

      if (
        certification !== undefined
      ) {
        userData.certification =
          String(
            certification
          ).trim();
      }

      /*
       * User.js stores experience as String.
       */
      if (
        experience !== undefined &&
        experience !== null &&
        String(experience).trim() !== ""
      ) {
        const numericExperience =
          Number(experience);

        if (
          Number.isNaN(
            numericExperience
          ) ||
          numericExperience < 0
        ) {
          return res.status(400).json({
            success: false,
            message:
              "Experience must be a valid number greater than or equal to 0.",
          });
        }

        userData.experience =
          String(numericExperience);
      }

      if (bio !== undefined) {
        userData.bio =
          String(bio).trim();
      }

      if (location !== undefined) {
        userData.location =
          String(location).trim();
      }
    }

    /*
     * --------------------------------------------------------------
     * CREATE USER
     * --------------------------------------------------------------
     *
     * IMPORTANT:
     *
     * Password hashing is handled automatically by
     * User.js pre-save middleware.
     *
     * Do NOT bcrypt.hash() here.
     */

    const user = await User.create(
      userData
    );

    return res.status(201).json({
      success: true,
      message:
        requestedRole === "admin"
          ? "Administrator account created successfully."
          : "Auditor account created successfully.",
      data: safeUser(user),
    });
  } catch (error) {
    /*
     * MongoDB duplicate key.
     */
    if (error?.code === 11000) {
      const duplicateField =
        Object.keys(
          error.keyPattern || {}
        )[0];

      if (
        duplicateField ===
        "auditorId"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "This Auditor ID is already in use.",
        });
      }

      if (
        duplicateField ===
        "email"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An account with this email already exists.",
        });
      }

      return res.status(409).json({
        success: false,
        message:
          "A unique user field already exists.",
      });
    }

    next(error);
  }
};

/*
|--------------------------------------------------------------------------
| UPDATE USER
|--------------------------------------------------------------------------
| PUT /api/users/:id
|--------------------------------------------------------------------------
|
| Role cannot be changed here.
|
| Email cannot be changed here.
|
| Ownership cannot be changed here.
|
|--------------------------------------------------------------------------
*/

export const updateUser = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const targetUser =
      await User.findOne({
        _id: id,
        isDeleted: false,
      }).select("+password");

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const currentRole =
      getCurrentUserRole(req);

    /*
     * --------------------------------------------------------------
     * AUTHORIZATION
     * --------------------------------------------------------------
     */

    if (
      currentRole !== "superadmin" &&
      currentRole !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to update users.",
      });
    }

    /*
     * SuperAdmin accounts cannot be changed
     * through this endpoint.
     */
    if (
      isTargetSuperAdmin(targetUser)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "SuperAdmin accounts cannot be modified here.",
      });
    }

    /*
     * Admin can only modify Auditor accounts.
     */
    if (
      currentRole === "admin" &&
      !adminCanManageTarget(targetUser)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Admins can only manage Auditor accounts.",
      });
    }

    /*
     * --------------------------------------------------------------
     * REQUEST DATA
     * --------------------------------------------------------------
     */

    const {
      firstName,
      lastName,
      email,
      phone,
      alternatePhone,
      profilePhoto,
      status,
      password,

      auditorId,
      designation,
      specialization,
      certification,
      experience,
      bio,
      location,
    } = req.body;

    /*
     * EMAIL
     * --------------------------------------------------------------
     * Email may be added or changed later for an Auditor. A blank
     * value removes it and disables login until an email is supplied.
     */
    if (email !== undefined) {
      const normalizedEmail = normalizeEmail(email);

      if (!normalizedEmail) {
        if (targetUser.role !== "auditor") {
          return res.status(400).json({
            success: false,
            message: "Email cannot be empty for Admin accounts.",
          });
        }
        targetUser.email = undefined;
        targetUser.status = "inactive";
        targetUser.isEmailVerified = false;
        targetUser.emailVerifiedAt = null;
      } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(normalizedEmail)) {
          return res.status(400).json({
            success: false,
            message: "Please enter a valid email address.",
          });
        }

        const existingEmail = await User.findOne({
          email: normalizedEmail,
          _id: { $ne: targetUser._id },
          isDeleted: { $ne: true },
        }).select("_id");

        if (existingEmail) {
          return res.status(409).json({
            success: false,
            message: "An account with this email already exists.",
          });
        }

        targetUser.email = normalizedEmail;
        targetUser.isEmailVerified = false;
        targetUser.emailVerifiedAt = null;
        targetUser.status = "inactive";
      }
    }

    /*
     * --------------------------------------------------------------
     * FIRST NAME
     * --------------------------------------------------------------
     */

    if (
      firstName !== undefined
    ) {
      const value =
        String(firstName).trim();

      if (!value && targetUser.role !== "auditor") {
        return res.status(400).json({
          success: false,
          message: "First name cannot be empty for Admin accounts.",
        });
      }
      if (value && value.length < 2) {
        return res.status(400).json({
          success: false,
          message: "First name must contain at least 2 characters.",
        });
      }

      targetUser.firstName = value;
    }

    /*
     * --------------------------------------------------------------
     * LAST NAME
     * --------------------------------------------------------------
     */

    if (
      lastName !== undefined
    ) {
      const value =
        String(lastName).trim();

      if (!value && targetUser.role !== "auditor") {
        return res.status(400).json({
          success: false,
          message: "Last name cannot be empty for Admin accounts.",
        });
      }
      if (value && value.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Last name must contain at least 2 characters.",
        });
      }

      targetUser.lastName = value;
    }

    /*
     * --------------------------------------------------------------
     * PHONE
     * --------------------------------------------------------------
     */

    if (
      phone !== undefined
    ) {
      targetUser.phone =
        String(phone).trim();
    }

    if (
      alternatePhone !== undefined
    ) {
      targetUser.alternatePhone =
        String(alternatePhone).trim();
    }

    /*
     * --------------------------------------------------------------
     * PROFILE PHOTO
     * --------------------------------------------------------------
     */

    if (
      profilePhoto !== undefined
    ) {
      targetUser.profilePhoto =
        String(profilePhoto).trim();
    }

    /*
     * --------------------------------------------------------------
     * STATUS
     * --------------------------------------------------------------
     */

    if (
      status !== undefined
    ) {
      const normalizedStatus =
        String(status)
          .trim()
          .toLowerCase();

      if (
        ![
          "active",
          "inactive",
          "blocked",
        ].includes(
          normalizedStatus
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid user status.",
        });
      }

      targetUser.status =
        normalizedStatus;

      /*
       * Reactivating an account clears login locks.
       */
      if (
        normalizedStatus ===
        "active"
      ) {
        targetUser.failedLoginAttempts = 0;
        targetUser.lockedUntil = null;
      }
    }

    /*
     * --------------------------------------------------------------
     * PASSWORD
     * --------------------------------------------------------------
     */

    if (
      password !== undefined &&
      String(password).trim()
    ) {
      const newPassword =
        String(password);

      const passwordError =
        validatePassword(
          newPassword
        );

      if (passwordError) {
        return res.status(400).json({
          success: false,
          message: passwordError,
        });
      }

      /*
       * Assign plain password.
       *
       * User.js pre-save middleware
       * hashes it automatically.
       */
      targetUser.password =
        newPassword;

      targetUser.passwordChangedAt =
        new Date();

      /*
       * If an administrator resets a password,
       * require the user to choose a new one.
       */
      targetUser.mustChangePassword =
        true;

      /*
       * Clear old lock state.
       */
      targetUser.failedLoginAttempts = 0;
      targetUser.lockedUntil = null;
    }

    /*
     * --------------------------------------------------------------
     * AUDITOR FIELDS
     * --------------------------------------------------------------
     */

    if (
      targetUser.role === "auditor"
    ) {
      /*
       * Auditor ID
       */
      if (
        auditorId !== undefined
      ) {
        const normalizedAuditorId =
          String(
            auditorId
          )
            .trim()
            .toUpperCase();

        if (
          normalizedAuditorId
        ) {
          const existingAuditor =
            await User.findOne({
              auditorId:
                normalizedAuditorId,
              _id: {
                $ne: targetUser._id,
              },
            });

          if (existingAuditor) {
            return res.status(409).json({
              success: false,
              message:
                "This Auditor ID is already in use.",
            });
          }

          targetUser.auditorId =
            normalizedAuditorId;
        } else {
          targetUser.auditorId =
            undefined;
        }
      }

      /*
       * Designation
       */
      if (
        designation !== undefined
      ) {
        targetUser.designation =
          String(
            designation
          ).trim();
      }

      /*
       * Specialization
       */
      if (
        specialization !== undefined
      ) {
        targetUser.specialization =
          String(
            specialization
          ).trim();
      }

      /*
       * Certification
       */
      if (
        certification !== undefined
      ) {
        targetUser.certification =
          String(
            certification
          ).trim();
      }

      /*
       * Experience
       *
       * User.js stores this as String.
       */
      if (
        experience !== undefined &&
        experience !== null
      ) {
        const experienceValue =
          String(
            experience
          ).trim();

        if (experienceValue) {
          const numericExperience =
            Number(
              experienceValue
            );

          if (
            Number.isNaN(
              numericExperience
            ) ||
            numericExperience < 0
          ) {
            return res.status(400).json({
              success: false,
              message:
                "Experience must be a valid number greater than or equal to 0.",
            });
          }

          targetUser.experience =
            String(
              numericExperience
            );
        } else {
          targetUser.experience =
            "";
        }
      }

      /*
       * Bio
       */
      if (
        bio !== undefined
      ) {
        targetUser.bio =
          String(bio).trim();
      }

      /*
       * Location
       */
      if (
        location !== undefined
      ) {
        targetUser.location =
          String(location).trim();
      }
    }

    /*
     * --------------------------------------------------------------
     * PROTECTED FIELDS
     * --------------------------------------------------------------
     *
     * These fields are intentionally ignored:
     *
     * role
     * createdBy
     * isDeleted
     * deletedAt
     *
     * Role changes should be a separate controlled operation.
     */

    await targetUser.save();

    return res.status(200).json({
      success: true,
      message:
        `${getUserName(targetUser)} updated successfully.`,
      data: safeUser(targetUser),
    });
  } catch (error) {
    /*
     * Duplicate email/auditor ID/etc.
     */
    if (
      error?.code === 11000
    ) {
      const duplicateField =
        Object.keys(
          error.keyPattern || {}
        )[0];

      if (
        duplicateField ===
        "auditorId"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "This Auditor ID is already in use.",
        });
      }

      if (
        duplicateField ===
        "email"
      ) {
        return res.status(409).json({
          success: false,
          message:
            "An account with this email already exists.",
        });
      }

      return res.status(409).json({
        success: false,
        message:
          "A unique user field already exists.",
      });
    }

    next(error);
  }
};

/*
|--------------------------------------------------------------------------
| DELETE USER
|--------------------------------------------------------------------------
| DELETE /api/users/:id
|--------------------------------------------------------------------------
|
| Soft delete.
|
| The document is retained because users may be referenced by:
|
| - Audit assignments
| - Audits
| - Audit history
| - Activity logs
| - Reports
| - Notifications
|
|--------------------------------------------------------------------------
*/

export const deleteUser = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const targetUser =
      await User.findOne({
        _id: id,
        isDeleted: false,
      });

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    /*
     * --------------------------------------------------------------
     * NEVER DELETE SUPERADMIN
     * --------------------------------------------------------------
     */

    if (
      targetUser.role ===
      "superadmin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "SuperAdmin accounts cannot be deleted.",
      });
    }

    const currentRole =
      getCurrentUserRole(req);

    /*
     * --------------------------------------------------------------
     * ADMIN
     * --------------------------------------------------------------
     *
     * Admin can only remove Auditors.
     */

    if (
      currentRole === "admin" &&
      targetUser.role !== "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Admins can only remove Auditor accounts.",
      });
    }

    /*
     * --------------------------------------------------------------
     * ROLE ACCESS
     * --------------------------------------------------------------
     */

    if (
      currentRole !== "superadmin" &&
      currentRole !== "admin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to remove this user.",
      });
    }

    /*
     * --------------------------------------------------------------
     * SOFT DELETE
     * --------------------------------------------------------------
     */

    targetUser.isDeleted = true;
    targetUser.deletedAt = new Date();

    /*
     * Disable login immediately.
     */
    targetUser.status = "inactive";

    /*
     * Clear security lock state.
     */
    targetUser.failedLoginAttempts = 0;
    targetUser.lockedUntil = null;

    await targetUser.save();

    return res.status(200).json({
      success: true,
      message:
        `${getUserName(targetUser)} removed successfully.`,
    });
  } catch (error) {
    next(error);
  }
};




























// // Backend/src/controllers/userController.js

// import mongoose from "mongoose";
// import User from "../models/User.js";

// /*
// |--------------------------------------------------------------------------
// | HELPERS
// |--------------------------------------------------------------------------
// */

// /**
//  * Convert a Mongoose user document into a safe response object.
//  *
//  * User.toSafeObject() is implemented in User.js.
//  * This helper also protects the controller if a plain object
//  * is returned somewhere.
//  */
// const safeUser = (user) => {
//   if (!user) {
//     return null;
//   }

//   if (typeof user.toSafeObject === "function") {
//     return user.toSafeObject();
//   }

//   const object = user.toObject
//     ? user.toObject()
//     : { ...user };

//   delete object.password;
//   delete object.passwordResetToken;
//   delete object.passwordResetExpires;
//   delete object.failedLoginAttempts;
//   delete object.lockedUntil;
//   delete object.lastLoginIp;

//   return object;
// };

// /**
//  * Check whether a MongoDB ID is valid.
//  */
// const isValidObjectId = (id) => {
//   return mongoose.Types.ObjectId.isValid(id);
// };

// /**
//  * Normalize email.
//  */
// const normalizeEmail = (email) => {
//   return String(email || "")
//     .trim()
//     .toLowerCase();
// };

// /**
//  * Get current authenticated user's role.
//  */
// const getCurrentUserRole = (req) => {
//   return req.user?.role;
// };

// /**
//  * Check SuperAdmin.
//  */
// const isSuperAdmin = (req) => {
//   return getCurrentUserRole(req) === "superadmin";
// };

// /**
//  * Check Admin.
//  */
// const isAdmin = (req) => {
//   return getCurrentUserRole(req) === "admin";
// };

// /**
//  * Get authenticated user's ID.
//  */
// const getCurrentUserId = (req) => {
//   return req.user?._id || req.user?.id || null;
// };

// /**
//  * Get user's display name.
//  */
// const getUserName = (user) => {
//   if (!user) {
//     return "User";
//   }

//   if (user.fullName) {
//     return user.fullName;
//   }

//   return (
//     `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
//     "User"
//   );
// };

// /**
//  * Check whether target user is SuperAdmin.
//  *
//  * Normal user-management endpoints never modify
//  * or delete SuperAdmin accounts.
//  */
// const isTargetSuperAdmin = (user) => {
//   return user?.role === "superadmin";
// };

// /**
//  * Admins can manage Auditors only.
//  */
// const adminCanManageTarget = (targetUser) => {
//   return targetUser?.role === "auditor";
// };

// /**
//  * SuperAdmin can manage Admin and Auditor accounts,
//  * but not another SuperAdmin.
//  */
// const superAdminCanManageTarget = (targetUser) => {
//   return (
//     targetUser &&
//     targetUser.role !== "superadmin"
//   );
// };

// /**
//  * Validate password strength.
//  */
// const validatePassword = (password) => {
//   if (!password) {
//     return "Password is required.";
//   }

//   if (password.length < 8) {
//     return "Password must contain at least 8 characters.";
//   }

//   if (!/[A-Z]/.test(password)) {
//     return "Password must contain at least one uppercase letter.";
//   }

//   if (!/[a-z]/.test(password)) {
//     return "Password must contain at least one lowercase letter.";
//   }

//   if (!/\d/.test(password)) {
//     return "Password must contain at least one number.";
//   }

//   return null;
// };

// /*
// |--------------------------------------------------------------------------
// | GET USERS
// |--------------------------------------------------------------------------
// | GET /api/users
// |--------------------------------------------------------------------------
// */

// export const getUsers = async (req, res, next) => {
//   try {
//     const currentRole = getCurrentUserRole(req);

//     const {
//       role,
//       status,
//       search,
//       page = 1,
//       limit = 10,
//     } = req.query;

//     /*
//      * --------------------------------------------------------------
//      * PAGINATION
//      * --------------------------------------------------------------
//      */

//     const parsedPage = Math.max(
//       Number(page) || 1,
//       1
//     );

//     const parsedLimit = Math.min(
//       Math.max(Number(limit) || 10, 1),
//       100
//     );

//     const skip =
//       (parsedPage - 1) * parsedLimit;

//     /*
//      * --------------------------------------------------------------
//      * BASE FILTER
//      * --------------------------------------------------------------
//      */

//     const filter = {
//       isDeleted: false,
//     };

//     /*
//      * --------------------------------------------------------------
//      * ROLE ACCESS
//      * --------------------------------------------------------------
//      *
//      * SuperAdmin:
//      *   Admin + Auditor
//      *
//      * Admin:
//      *   Auditor only
//      *
//      */

//     if (currentRole === "superadmin") {
//       const requestedRole = String(role || "")
//         .trim()
//         .toLowerCase();

//       /*
//        * SuperAdmin accounts are intentionally excluded
//        * from normal user management.
//        */
//       if (requestedRole === "superadmin") {
//         return res.status(200).json({
//           success: true,
//           message: "Users fetched successfully.",
//           data: [],
//           pagination: {
//             page: parsedPage,
//             limit: parsedLimit,
//             total: 0,
//             totalPages: 0,
//             hasNextPage: false,
//             hasPreviousPage: parsedPage > 1,
//           },
//         });
//       }

//       if (
//         requestedRole === "admin" ||
//         requestedRole === "auditor"
//       ) {
//         filter.role = requestedRole;
//       } else {
//         filter.role = {
//           $in: ["admin", "auditor"],
//         };
//       }
//     } else if (currentRole === "admin") {
//       /*
//        * Admin can only see Auditors.
//        */
//       filter.role = "auditor";
//     } else {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to view users.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * STATUS FILTER
//      * --------------------------------------------------------------
//      */

//     const normalizedStatus = String(status || "")
//       .trim()
//       .toLowerCase();

//     if (
//       ["active", "inactive", "blocked"].includes(
//         normalizedStatus
//       )
//     ) {
//       filter.status = normalizedStatus;
//     }

//     /*
//      * --------------------------------------------------------------
//      * SEARCH
//      * --------------------------------------------------------------
//      */

//     if (search && String(search).trim()) {
//       const searchValue = String(search).trim();

//       const escapedSearch = searchValue.replace(
//         /[.*+?^${}()|[\]\\]/g,
//         "\\$&"
//       );

//       const regex = new RegExp(
//         escapedSearch,
//         "i"
//       );

//       filter.$or = [
//         {
//           firstName: regex,
//         },
//         {
//           lastName: regex,
//         },
//         {
//           email: regex,
//         },
//         {
//           phone: regex,
//         },
//         {
//           alternatePhone: regex,
//         },
//         {
//           auditorId: regex,
//         },
//         {
//           designation: regex,
//         },
//         {
//           specialization: regex,
//         },
//       ];
//     }

//     /*
//      * --------------------------------------------------------------
//      * QUERY
//      * --------------------------------------------------------------
//      */

//     const [users, total] = await Promise.all([
//       User.find(filter)
//         .sort({
//           createdAt: -1,
//         })
//         .skip(skip)
//         .limit(parsedLimit),

//       User.countDocuments(filter),
//     ]);

//     const totalPages =
//       total === 0
//         ? 0
//         : Math.ceil(
//             total / parsedLimit
//           );

//     return res.status(200).json({
//       success: true,
//       message: "Users fetched successfully.",
//       data: users.map(safeUser),

//       pagination: {
//         page: parsedPage,
//         limit: parsedLimit,
//         total,
//         totalPages,
//         hasNextPage:
//           parsedPage < totalPages,
//         hasPreviousPage:
//           parsedPage > 1,
//       },
//     });
//   } catch (error) {
//     next(error);
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | GET USER BY ID
// |--------------------------------------------------------------------------
// | GET /api/users/:id
// |--------------------------------------------------------------------------
// */

// export const getUserById = async (
//   req,
//   res,
//   next
// ) => {
//   try {
//     const { id } = req.params;

//     if (!isValidObjectId(id)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid user ID.",
//       });
//     }

//     const user = await User.findOne({
//       _id: id,
//       isDeleted: false,
//     });

//     if (!user) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found.",
//       });
//     }

//     const currentRole =
//       getCurrentUserRole(req);

//     /*
//      * --------------------------------------------------------------
//      * ACCESS CONTROL
//      * --------------------------------------------------------------
//      */

//     if (currentRole === "admin") {
//       if (!adminCanManageTarget(user)) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "Admins can only access Auditor accounts.",
//         });
//       }
//     }

//     if (currentRole === "superadmin") {
//       if (!superAdminCanManageTarget(user)) {
//         return res.status(403).json({
//           success: false,
//           message:
//             "SuperAdmin accounts cannot be managed here.",
//         });
//       }
//     }

//     if (
//       currentRole !== "superadmin" &&
//       currentRole !== "admin"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to access users.",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: "User fetched successfully.",
//       data: safeUser(user),
//     });
//   } catch (error) {
//     next(error);
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | CREATE USER
// |--------------------------------------------------------------------------
// | POST /api/users
// |--------------------------------------------------------------------------
// |
// | SuperAdmin:
// |   - Admin
// |   - Auditor
// |
// | Admin:
// |   - Auditor
// |
// | Auditor:
// |   - Not allowed
// |
// |--------------------------------------------------------------------------
// */

// export const createUser = async (
//   req,
//   res,
//   next
// ) => {
//   try {
//     const currentRole =
//       getCurrentUserRole(req);

//     /*
//      * --------------------------------------------------------------
//      * AUTHORIZATION
//      * --------------------------------------------------------------
//      */

//     if (
//       currentRole !== "superadmin" &&
//       currentRole !== "admin"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to create users.",
//       });
//     }

//     const {
//       firstName,
//       lastName,
//       email,
//       phone,
//       alternatePhone,
//       password,
//       role,
//       status,
//       profilePhoto,

//       /*
//        * Auditor-specific fields
//        */
//       auditorId,
//       designation,
//       specialization,
//       certification,
//       experience,
//       bio,
//       location,
//     } = req.body;

//     /*
//      * --------------------------------------------------------------
//      * BASIC VALIDATION
//      * --------------------------------------------------------------
//      */

//     if (!String(firstName || "").trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "First name is required.",
//       });
//     }

//     if (!String(lastName || "").trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Last name is required.",
//       });
//     }

//     if (!String(email || "").trim()) {
//       return res.status(400).json({
//         success: false,
//         message: "Email is required.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * EMAIL VALIDATION
//      * --------------------------------------------------------------
//      */

//     const normalizedEmail =
//       normalizeEmail(email);

//     const emailRegex =
//       /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

//     if (!emailRegex.test(normalizedEmail)) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Please enter a valid email address.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * PASSWORD VALIDATION
//      * --------------------------------------------------------------
//      */

//     const passwordError =
//       validatePassword(password);

//     if (passwordError) {
//       return res.status(400).json({
//         success: false,
//         message: passwordError,
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * ROLE VALIDATION
//      * --------------------------------------------------------------
//      */

//     const requestedRole = String(role || "")
//       .trim()
//       .toLowerCase();

//     if (
//       !["admin", "auditor"].includes(
//         requestedRole
//       )
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Only Admin and Auditor accounts can be created.",
//       });
//     }

//     /*
//      * Admin can create Auditor only.
//      */
//     if (
//       currentRole === "admin" &&
//       requestedRole !== "auditor"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "Admins can only create Auditor accounts.",
//       });
//     }

//     /*
//      * SuperAdmin can create Admin or Auditor.
//      */
//     if (
//       currentRole === "superadmin" &&
//       !["admin", "auditor"].includes(
//         requestedRole
//       )
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to create this role.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * CURRENT USER
//      * --------------------------------------------------------------
//      */

//     const currentUserId =
//       getCurrentUserId(req);

//     if (!currentUserId) {
//       return res.status(401).json({
//         success: false,
//         message:
//           "Authenticated user could not be identified.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * EMAIL DUPLICATE CHECK
//      * --------------------------------------------------------------
//      */

//     const existingUser =
//       await User.findOne({
//         email: normalizedEmail,
//       });

//     if (existingUser) {
//       if (existingUser.isDeleted) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "This email belongs to a previously deleted account.",
//         });
//       }

//       return res.status(409).json({
//         success: false,
//         message:
//           "An account with this email already exists.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * AUDITOR ID
//      * --------------------------------------------------------------
//      *
//      * auditorId is unique + sparse in User.js.
//      */

//     let normalizedAuditorId;

//     if (requestedRole === "auditor") {
//       const suppliedAuditorId = String(
//         auditorId ?? ""
//       ).trim();

//       if (suppliedAuditorId) {
//         normalizedAuditorId = suppliedAuditorId
//           .toUpperCase();

//         const existingAuditor =
//           await User.findOne({
//             auditorId: normalizedAuditorId,
//           });

//         if (existingAuditor) {
//           return res.status(409).json({
//             success: false,
//             message:
//               "This Auditor ID is already in use. Please use a different Auditor ID or leave it blank to generate one automatically.",
//           });
//         }
//       } else {
//         // Generate a unique Auditor ID when the form leaves it blank.
//         // The unique index in User.js remains the final protection.
//         for (let attempt = 0; attempt < 5; attempt += 1) {
//           const candidate = `AUD-${Date.now().toString().slice(-8)}${Math.floor(Math.random() * 90 + 10)}`;
//           const exists = await User.exists({
//             auditorId: candidate,
//           });

//           if (!exists) {
//             normalizedAuditorId = candidate;
//             break;
//           }
//         }

//         if (!normalizedAuditorId) {
//           return res.status(500).json({
//             success: false,
//             message: "Unable to generate a unique Auditor ID. Please try again.",
//           });
//         }
//       }
//     }

//     /*
//      * --------------------------------------------------------------
//      * STATUS
//      * --------------------------------------------------------------
//      */

//     const normalizedStatus = String(
//       status || "active"
//     )
//       .trim()
//       .toLowerCase();

//     if (
//       ![
//         "active",
//         "inactive",
//         "blocked",
//       ].includes(normalizedStatus)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Invalid account status.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * CREATE DATA
//      * --------------------------------------------------------------
//      */

//     const userData = {
//       firstName: String(
//         firstName
//       ).trim(),

//       lastName: String(
//         lastName
//       ).trim(),

//       email: normalizedEmail,

//       phone:
//         phone !== undefined
//           ? String(phone).trim()
//           : "",

//       alternatePhone:
//         alternatePhone !== undefined
//           ? String(alternatePhone).trim()
//           : "",

//       password,

//       role: requestedRole,

//       status: normalizedStatus,

//       profilePhoto:
//         profilePhoto !== undefined
//           ? String(profilePhoto).trim()
//           : "",

//       createdBy: currentUserId,

//       /*
//        * New internal accounts should change their
//        * initial password after first login.
//        */
//       mustChangePassword: true,

//       isDeleted: false,
//     };

//     /*
//      * --------------------------------------------------------------
//      * AUDITOR FIELDS
//      * --------------------------------------------------------------
//      */

//     if (requestedRole === "auditor") {
//       if (normalizedAuditorId) {
//         userData.auditorId =
//           normalizedAuditorId;
//       }

//       if (
//         designation !== undefined
//       ) {
//         userData.designation =
//           String(designation).trim();
//       }

//       if (
//         specialization !== undefined
//       ) {
//         userData.specialization =
//           String(
//             specialization
//           ).trim();
//       }

//       if (
//         certification !== undefined
//       ) {
//         userData.certification =
//           String(
//             certification
//           ).trim();
//       }

//       /*
//        * User.js stores experience as String.
//        */
//       if (
//         experience !== undefined &&
//         experience !== null &&
//         String(experience).trim() !== ""
//       ) {
//         const numericExperience =
//           Number(experience);

//         if (
//           Number.isNaN(
//             numericExperience
//           ) ||
//           numericExperience < 0
//         ) {
//           return res.status(400).json({
//             success: false,
//             message:
//               "Experience must be a valid number greater than or equal to 0.",
//           });
//         }

//         userData.experience =
//           String(numericExperience);
//       }

//       if (bio !== undefined) {
//         userData.bio =
//           String(bio).trim();
//       }

//       if (location !== undefined) {
//         userData.location =
//           String(location).trim();
//       }
//     }

//     /*
//      * --------------------------------------------------------------
//      * CREATE USER
//      * --------------------------------------------------------------
//      *
//      * IMPORTANT:
//      *
//      * Password hashing is handled automatically by
//      * User.js pre-save middleware.
//      *
//      * Do NOT bcrypt.hash() here.
//      */

//     const user = await User.create(
//       userData
//     );

//     return res.status(201).json({
//       success: true,
//       message:
//         requestedRole === "admin"
//           ? "Administrator account created successfully."
//           : "Auditor account created successfully.",
//       data: safeUser(user),
//     });
//   } catch (error) {
//     /*
//      * MongoDB duplicate key.
//      */
//     if (error?.code === 11000) {
//       const duplicateField =
//         Object.keys(
//           error.keyPattern || {}
//         )[0];

//       if (
//         duplicateField ===
//         "auditorId"
//       ) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "This Auditor ID is already in use.",
//         });
//       }

//       if (
//         duplicateField ===
//         "email"
//       ) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "An account with this email already exists.",
//         });
//       }

//       return res.status(409).json({
//         success: false,
//         message:
//           "A unique user field already exists.",
//       });
//     }

//     next(error);
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | UPDATE USER
// |--------------------------------------------------------------------------
// | PUT /api/users/:id
// |--------------------------------------------------------------------------
// |
// | Role cannot be changed here.
// |
// | Email cannot be changed here.
// |
// | Ownership cannot be changed here.
// |
// |--------------------------------------------------------------------------
// */

// export const updateUser = async (
//   req,
//   res,
//   next
// ) => {
//   try {
//     const { id } = req.params;

//     if (!isValidObjectId(id)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid user ID.",
//       });
//     }

//     const targetUser =
//       await User.findOne({
//         _id: id,
//         isDeleted: false,
//       }).select("+password");

//     if (!targetUser) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found.",
//       });
//     }

//     const currentRole =
//       getCurrentUserRole(req);

//     /*
//      * --------------------------------------------------------------
//      * AUTHORIZATION
//      * --------------------------------------------------------------
//      */

//     if (
//       currentRole !== "superadmin" &&
//       currentRole !== "admin"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to update users.",
//       });
//     }

//     /*
//      * SuperAdmin accounts cannot be changed
//      * through this endpoint.
//      */
//     if (
//       isTargetSuperAdmin(targetUser)
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "SuperAdmin accounts cannot be modified here.",
//       });
//     }

//     /*
//      * Admin can only modify Auditor accounts.
//      */
//     if (
//       currentRole === "admin" &&
//       !adminCanManageTarget(targetUser)
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "Admins can only manage Auditor accounts.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * REQUEST DATA
//      * --------------------------------------------------------------
//      */

//     const {
//       firstName,
//       lastName,
//       phone,
//       alternatePhone,
//       profilePhoto,
//       status,
//       password,

//       auditorId,
//       designation,
//       specialization,
//       certification,
//       experience,
//       bio,
//       location,
//     } = req.body;

//     /*
//      * --------------------------------------------------------------
//      * FIRST NAME
//      * --------------------------------------------------------------
//      */

//     if (
//       firstName !== undefined
//     ) {
//       const value =
//         String(firstName).trim();

//       if (!value) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "First name cannot be empty.",
//         });
//       }

//       targetUser.firstName =
//         value;
//     }

//     /*
//      * --------------------------------------------------------------
//      * LAST NAME
//      * --------------------------------------------------------------
//      */

//     if (
//       lastName !== undefined
//     ) {
//       const value =
//         String(lastName).trim();

//       if (!value) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Last name cannot be empty.",
//         });
//       }

//       targetUser.lastName =
//         value;
//     }

//     /*
//      * --------------------------------------------------------------
//      * PHONE
//      * --------------------------------------------------------------
//      */

//     if (
//       phone !== undefined
//     ) {
//       targetUser.phone =
//         String(phone).trim();
//     }

//     if (
//       alternatePhone !== undefined
//     ) {
//       targetUser.alternatePhone =
//         String(alternatePhone).trim();
//     }

//     /*
//      * --------------------------------------------------------------
//      * PROFILE PHOTO
//      * --------------------------------------------------------------
//      */

//     if (
//       profilePhoto !== undefined
//     ) {
//       targetUser.profilePhoto =
//         String(profilePhoto).trim();
//     }

//     /*
//      * --------------------------------------------------------------
//      * STATUS
//      * --------------------------------------------------------------
//      */

//     if (
//       status !== undefined
//     ) {
//       const normalizedStatus =
//         String(status)
//           .trim()
//           .toLowerCase();

//       if (
//         ![
//           "active",
//           "inactive",
//           "blocked",
//         ].includes(
//           normalizedStatus
//         )
//       ) {
//         return res.status(400).json({
//           success: false,
//           message:
//             "Invalid user status.",
//         });
//       }

//       targetUser.status =
//         normalizedStatus;

//       /*
//        * Reactivating an account clears login locks.
//        */
//       if (
//         normalizedStatus ===
//         "active"
//       ) {
//         targetUser.failedLoginAttempts = 0;
//         targetUser.lockedUntil = null;
//       }
//     }

//     /*
//      * --------------------------------------------------------------
//      * PASSWORD
//      * --------------------------------------------------------------
//      */

//     if (
//       password !== undefined &&
//       String(password).trim()
//     ) {
//       const newPassword =
//         String(password);

//       const passwordError =
//         validatePassword(
//           newPassword
//         );

//       if (passwordError) {
//         return res.status(400).json({
//           success: false,
//           message: passwordError,
//         });
//       }

//       /*
//        * Assign plain password.
//        *
//        * User.js pre-save middleware
//        * hashes it automatically.
//        */
//       targetUser.password =
//         newPassword;

//       targetUser.passwordChangedAt =
//         new Date();

//       /*
//        * If an administrator resets a password,
//        * require the user to choose a new one.
//        */
//       targetUser.mustChangePassword =
//         true;

//       /*
//        * Clear old lock state.
//        */
//       targetUser.failedLoginAttempts = 0;
//       targetUser.lockedUntil = null;
//     }

//     /*
//      * --------------------------------------------------------------
//      * AUDITOR FIELDS
//      * --------------------------------------------------------------
//      */

//     if (
//       targetUser.role === "auditor"
//     ) {
//       /*
//        * Auditor ID
//        */
//       if (
//         auditorId !== undefined
//       ) {
//         const normalizedAuditorId =
//           String(
//             auditorId
//           )
//             .trim()
//             .toUpperCase();

//         if (
//           normalizedAuditorId
//         ) {
//           const existingAuditor =
//             await User.findOne({
//               auditorId:
//                 normalizedAuditorId,
//               _id: {
//                 $ne: targetUser._id,
//               },
//             });

//           if (existingAuditor) {
//             return res.status(409).json({
//               success: false,
//               message:
//                 "This Auditor ID is already in use.",
//             });
//           }

//           targetUser.auditorId =
//             normalizedAuditorId;
//         } else {
//           targetUser.auditorId =
//             undefined;
//         }
//       }

//       /*
//        * Designation
//        */
//       if (
//         designation !== undefined
//       ) {
//         targetUser.designation =
//           String(
//             designation
//           ).trim();
//       }

//       /*
//        * Specialization
//        */
//       if (
//         specialization !== undefined
//       ) {
//         targetUser.specialization =
//           String(
//             specialization
//           ).trim();
//       }

//       /*
//        * Certification
//        */
//       if (
//         certification !== undefined
//       ) {
//         targetUser.certification =
//           String(
//             certification
//           ).trim();
//       }

//       /*
//        * Experience
//        *
//        * User.js stores this as String.
//        */
//       if (
//         experience !== undefined &&
//         experience !== null
//       ) {
//         const experienceValue =
//           String(
//             experience
//           ).trim();

//         if (experienceValue) {
//           const numericExperience =
//             Number(
//               experienceValue
//             );

//           if (
//             Number.isNaN(
//               numericExperience
//             ) ||
//             numericExperience < 0
//           ) {
//             return res.status(400).json({
//               success: false,
//               message:
//                 "Experience must be a valid number greater than or equal to 0.",
//             });
//           }

//           targetUser.experience =
//             String(
//               numericExperience
//             );
//         } else {
//           targetUser.experience =
//             "";
//         }
//       }

//       /*
//        * Bio
//        */
//       if (
//         bio !== undefined
//       ) {
//         targetUser.bio =
//           String(bio).trim();
//       }

//       /*
//        * Location
//        */
//       if (
//         location !== undefined
//       ) {
//         targetUser.location =
//           String(location).trim();
//       }
//     }

//     /*
//      * --------------------------------------------------------------
//      * PROTECTED FIELDS
//      * --------------------------------------------------------------
//      *
//      * These fields are intentionally ignored:
//      *
//      * email
//      * role
//      * createdBy
//      * isDeleted
//      * deletedAt
//      *
//      * Role changes should be a separate controlled operation.
//      */

//     await targetUser.save();

//     return res.status(200).json({
//       success: true,
//       message:
//         `${getUserName(targetUser)} updated successfully.`,
//       data: safeUser(targetUser),
//     });
//   } catch (error) {
//     /*
//      * Duplicate email/auditor ID/etc.
//      */
//     if (
//       error?.code === 11000
//     ) {
//       const duplicateField =
//         Object.keys(
//           error.keyPattern || {}
//         )[0];

//       if (
//         duplicateField ===
//         "auditorId"
//       ) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "This Auditor ID is already in use.",
//         });
//       }

//       if (
//         duplicateField ===
//         "email"
//       ) {
//         return res.status(409).json({
//           success: false,
//           message:
//             "An account with this email already exists.",
//         });
//       }

//       return res.status(409).json({
//         success: false,
//         message:
//           "A unique user field already exists.",
//       });
//     }

//     next(error);
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | DELETE USER
// |--------------------------------------------------------------------------
// | DELETE /api/users/:id
// |--------------------------------------------------------------------------
// |
// | Soft delete.
// |
// | The document is retained because users may be referenced by:
// |
// | - Audit assignments
// | - Audits
// | - Audit history
// | - Activity logs
// | - Reports
// | - Notifications
// |
// |--------------------------------------------------------------------------
// */

// export const deleteUser = async (
//   req,
//   res,
//   next
// ) => {
//   try {
//     const { id } = req.params;

//     if (!isValidObjectId(id)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid user ID.",
//       });
//     }

//     const targetUser =
//       await User.findOne({
//         _id: id,
//         isDeleted: false,
//       });

//     if (!targetUser) {
//       return res.status(404).json({
//         success: false,
//         message: "User not found.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * NEVER DELETE SUPERADMIN
//      * --------------------------------------------------------------
//      */

//     if (
//       targetUser.role ===
//       "superadmin"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "SuperAdmin accounts cannot be deleted.",
//       });
//     }

//     const currentRole =
//       getCurrentUserRole(req);

//     /*
//      * --------------------------------------------------------------
//      * ADMIN
//      * --------------------------------------------------------------
//      *
//      * Admin can only remove Auditors.
//      */

//     if (
//       currentRole === "admin" &&
//       targetUser.role !== "auditor"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "Admins can only remove Auditor accounts.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * ROLE ACCESS
//      * --------------------------------------------------------------
//      */

//     if (
//       currentRole !== "superadmin" &&
//       currentRole !== "admin"
//     ) {
//       return res.status(403).json({
//         success: false,
//         message:
//           "You are not authorized to remove this user.",
//       });
//     }

//     /*
//      * --------------------------------------------------------------
//      * SOFT DELETE
//      * --------------------------------------------------------------
//      */

//     targetUser.isDeleted = true;
//     targetUser.deletedAt = new Date();

//     /*
//      * Disable login immediately.
//      */
//     targetUser.status = "inactive";

//     /*
//      * Clear security lock state.
//      */
//     targetUser.failedLoginAttempts = 0;
//     targetUser.lockedUntil = null;

//     await targetUser.save();

//     return res.status(200).json({
//       success: true,
//       message:
//         `${getUserName(targetUser)} removed successfully.`,
//     });
//   } catch (error) {
//     next(error);
//   }
// };
/*
|--------------------------------------------------------------------------
| RESET USER PASSWORD (SuperAdmin only)
|--------------------------------------------------------------------------
|
| PATCH /api/users/:id/password
| body: { newPassword, mustChangePassword? }
|
*/
export const resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword, password, mustChangePassword } = req.body || {};
    const nextPassword = String(newPassword || password || "");

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    if (nextPassword.length < 8 || !/[A-Z]/.test(nextPassword) || !/[a-z]/.test(nextPassword) || !/\d/.test(nextPassword)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and include uppercase, lowercase and a number.",
      });
    }

    const user = await User.findOne({ _id: id, isDeleted: { $ne: true } }).select("+password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    user.password = nextPassword;
    user.mustChangePassword = Boolean(mustChangePassword);
    if ("loginAttempts" in user) user.loginAttempts = 0;
    if ("lockUntil" in user) user.lockUntil = undefined;
    // An account created without login details becomes usable once a password is set.
    if (user.status === "inactive" && user.email) user.status = "active";
    await user.save();

    return res.status(200).json({
      success: true,
      message: `Password updated for ${[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email}.`,
    });
  } catch (error) {
    console.error("Reset user password error:", error);
    return res.status(500).json({ success: false, message: error?.message || "Failed to update password." });
  }
};
