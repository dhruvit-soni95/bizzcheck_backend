// backend/src/controllers/authController.js

import crypto from "crypto";
import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";

/*
|--------------------------------------------------------------------------
| AUTH CONTROLLER
|--------------------------------------------------------------------------
|
| Supported roles:
|
|   superadmin
|   admin
|   auditor
|
| IMPORTANT:
|
| There is NO public signup/register endpoint.
|
| Accounts are created internally by:
|
|   SuperAdmin -> Admin
|   SuperAdmin -> Auditor
|   Admin      -> Auditor
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| Helper: Send user response
|--------------------------------------------------------------------------
*/

const sendUserResponse = (res, user, token = null, statusCode = 200) => {
  const safeUser =
    typeof user.toSafeObject === "function"
      ? user.toSafeObject()
      : {
          id: user._id,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
          phone: user.phone,
          profilePhoto: user.profilePhoto,
          role: user.role,
          status: user.status,
          auditorId: user.auditorId,
          designation: user.designation,
          specialization: user.specialization,
          certification: user.certification,
          experience: user.experience,
          bio: user.bio,
          location: user.location,
          isEmailVerified: user.isEmailVerified,
          mustChangePassword: user.mustChangePassword,
          lastLoginAt: user.lastLoginAt,
          notificationPreferences: user.notificationPreferences,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        };

  const response = {
    success: true,
    user: safeUser,
  };

  if (token) {
    response.token = token;
  }

  return res.status(statusCode).json(response);
};

/*
|--------------------------------------------------------------------------
| LOGIN
|--------------------------------------------------------------------------
|
| POST /api/auth/login
|
| Login is available to:
|
|   - SuperAdmin
|   - Admin
|   - Auditor
|
| There is no registration here.
|
|--------------------------------------------------------------------------
*/

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    /*
    |--------------------------------------------------------------------------
    | Validate request
    |--------------------------------------------------------------------------
    */

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    /*
    |--------------------------------------------------------------------------
    | Find user
    |--------------------------------------------------------------------------
    |
    | password has select:false in User.js, so we explicitly include it.
    |
    |--------------------------------------------------------------------------
    */

    const user = await User.findOne({
      email: normalizedEmail,
      isDeleted: false,
    }).select("+password");

    /*
    |--------------------------------------------------------------------------
    | Don't reveal whether email exists
    |--------------------------------------------------------------------------
    */

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Check account status
    |--------------------------------------------------------------------------
    */

    if (user.status === "inactive") {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Please contact the administrator.",
      });
    }

    if (user.status === "blocked") {
      return res.status(403).json({
        success: false,
        message:
          "Your account has been blocked. Please contact the administrator.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Check account lock
    |--------------------------------------------------------------------------
    */

    if (user.isLocked()) {
      const remainingMinutes = Math.ceil(
        (user.lockedUntil.getTime() - Date.now()) / 60000
      );

      return res.status(423).json({
        success: false,
        message: `Too many failed login attempts. Please try again in approximately ${remainingMinutes} minute(s).`,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Check password
    |--------------------------------------------------------------------------
    */

    const isPasswordCorrect = await user.comparePassword(password);

    if (!isPasswordCorrect) {
      await user.registerFailedLogin();

      const remainingAttempts = Math.max(
        0,
        5 - user.failedLoginAttempts
      );

      if (user.isLocked()) {
        return res.status(423).json({
          success: false,
          message:
            "Too many failed login attempts. Your account has been temporarily locked for 15 minutes.",
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
        remainingAttempts,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Reset failed login attempts
    |--------------------------------------------------------------------------
    */

    await user.resetLoginAttempts();

    /*
    |--------------------------------------------------------------------------
    | Update last login
    |--------------------------------------------------------------------------
    */

    const ipAddress =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      "";

    await user.updateLastLogin(ipAddress);

    /*
    |--------------------------------------------------------------------------
    | Generate JWT
    |--------------------------------------------------------------------------
    */

    const token = generateToken(user._id);

    /*
    |--------------------------------------------------------------------------
    | Return user + token
    |--------------------------------------------------------------------------
    */

    return sendUserResponse(res, user, token, 200);
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to login. Please try again later.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| GET CURRENT USER
|--------------------------------------------------------------------------
|
| GET /api/auth/me
|
| Requires authentication middleware.
|
| req.user is populated by authMiddleware.
|
|--------------------------------------------------------------------------
*/

export const getMe = async (req, res) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findOne({
      _id: req.user._id,
      isDeleted: false,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    if (!user.isActive()) {
      return res.status(403).json({
        success: false,
        message: "Your account is no longer active.",
      });
    }

    return sendUserResponse(res, user);
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch current user.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| LOGOUT
|--------------------------------------------------------------------------
|
| POST /api/auth/logout
|
| JWT authentication is stateless.
|
| Therefore the frontend removes the token.
|
| This endpoint exists so the frontend has a clean logout API.
|
| If you later add refresh tokens/session storage, this endpoint can
| invalidate them.
|
|--------------------------------------------------------------------------
*/

export const logout = async (req, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  } catch (error) {
    console.error("Logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to logout.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| CHANGE PASSWORD
|--------------------------------------------------------------------------
|
| POST /api/auth/change-password
|
| Requires authentication.
|
| Body:
|
| {
|   "currentPassword": "...",
|   "newPassword": "..."
| }
|
|--------------------------------------------------------------------------
*/

export const changePassword = async (req, res) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const { currentPassword, newPassword } = req.body;

    /*
    |--------------------------------------------------------------------------
    | Validate input
    |--------------------------------------------------------------------------
    */

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required.",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters long.",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message:
          "New password must be different from your current password.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Get password
    |--------------------------------------------------------------------------
    */

    const user = await User.findOne({
      _id: req.user._id,
      isDeleted: false,
    }).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Verify current password
    |--------------------------------------------------------------------------
    */

    const isCurrentPasswordCorrect =
      await user.comparePassword(currentPassword);

    if (!isCurrentPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Update password
    |--------------------------------------------------------------------------
    */

    user.password = newPassword;
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();

    await user.save();

    /*
    |--------------------------------------------------------------------------
    | Generate new token
    |--------------------------------------------------------------------------
    |
    | User gets a fresh token after changing password.
    |
    |--------------------------------------------------------------------------
    */

    const token = generateToken(user._id);

    return sendUserResponse(res, user, token, 200);
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to change password.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| FORGOT PASSWORD
|--------------------------------------------------------------------------
|
| POST /api/auth/forgot-password
|
| Body:
|
| {
|   "email": "user@example.com"
| }
|
| IMPORTANT:
|
| We intentionally don't reveal whether the email exists.
|
|--------------------------------------------------------------------------
*/

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail,
      isDeleted: false,
    });

    /*
    |--------------------------------------------------------------------------
    | Don't reveal account existence
    |--------------------------------------------------------------------------
    */

    if (!user) {
      return res.status(200).json({
        success: true,
        message:
          "If an account exists with this email, password reset instructions have been sent.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Generate raw reset token
    |--------------------------------------------------------------------------
    */

    const rawToken = crypto.randomBytes(32).toString("hex");

    /*
    |--------------------------------------------------------------------------
    | Store hashed token in database
    |--------------------------------------------------------------------------
    */

    const hashedToken = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    user.passwordResetToken = hashedToken;

    /*
    |--------------------------------------------------------------------------
    | Token expires after 15 minutes
    |--------------------------------------------------------------------------
    */

    user.passwordResetExpires = new Date(
      Date.now() + 15 * 60 * 1000
    );

    await user.save({
      validateBeforeSave: false,
    });

    /*
    |--------------------------------------------------------------------------
    | Reset URL
    |--------------------------------------------------------------------------
    |
    | The frontend can use this token to open:
    |
    | /reset-password/:token
    |
    | Configure FRONTEND_URL in backend .env.
    |
    |--------------------------------------------------------------------------
    */

    const frontendUrl =
      process.env.FRONTEND_URL || "http://localhost:5173";

    const resetUrl =
      `${frontendUrl}/reset-password/${rawToken}`;

    /*
    |--------------------------------------------------------------------------
    | TODO: SEND EMAIL
    |--------------------------------------------------------------------------
    |
    | Later your emailService.js should send resetUrl to the user.
    |
    | For development we return the URL only when NODE_ENV !== production.
    |
    |--------------------------------------------------------------------------
    */

    if (process.env.NODE_ENV !== "production") {
      console.log("Password reset URL:", resetUrl);
    }

    const response = {
      success: true,
      message:
        "If an account exists with this email, password reset instructions have been sent.",
    };

    /*
    |--------------------------------------------------------------------------
    | Development helper
    |--------------------------------------------------------------------------
    |
    | This is useful while developing the frontend.
    |
    | It MUST NOT be returned in production.
    |
    |--------------------------------------------------------------------------
    */

    if (process.env.NODE_ENV !== "production") {
      response.resetUrl = resetUrl;
      response.resetToken = rawToken;
    }

    return res.status(200).json(response);
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      success: false,
      message:
        "Unable to process password reset request. Please try again later.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| RESET PASSWORD
|--------------------------------------------------------------------------
|
| POST /api/auth/reset-password/:token
|
| Body:
|
| {
|   "password": "newPassword"
| }
|
|--------------------------------------------------------------------------
*/

export const resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Password reset token is required.",
      });
    }

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "New password is required.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Hash incoming reset token
    |--------------------------------------------------------------------------
    */

    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    /*
    |--------------------------------------------------------------------------
    | Find account with valid token
    |--------------------------------------------------------------------------
    */

    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: {
        $gt: new Date(),
      },
      isDeleted: false,
    }).select("+password +passwordResetToken +passwordResetExpires");

    if (!user) {
      return res.status(400).json({
        success: false,
        message:
          "Password reset token is invalid or has expired.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Set new password
    |--------------------------------------------------------------------------
    */

    user.password = password;
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    user.mustChangePassword = false;
    user.passwordChangedAt = new Date();

    /*
    |--------------------------------------------------------------------------
    | Reset security lock
    |--------------------------------------------------------------------------
    */

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;

    await user.save();

    /*
    |--------------------------------------------------------------------------
    | Generate new login token
    |--------------------------------------------------------------------------
    */

    const authToken = generateToken(user._id);

    return sendUserResponse(res, user, authToken, 200);
  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reset password.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| UPDATE PROFILE
|--------------------------------------------------------------------------
|
| PUT /api/auth/profile
|
| Requires authentication.
|
| Auditor/Admin/SuperAdmin can update their own basic profile.
|
| IMPORTANT:
|
| Role, email, auditorId and account status are NOT changed here.
|
|--------------------------------------------------------------------------
*/

export const updateProfile = async (req, res) => {
  try {
    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const {
      firstName,
      lastName,
      phone,
      profilePhoto,
      designation,
      specialization,
      certification,
      experience,
      bio,
      location,
      notificationPreferences,
    } = req.body;

    const user = await User.findOne({
      _id: req.user._id,
      isDeleted: false,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Update only allowed fields
    |--------------------------------------------------------------------------
    */

    if (firstName !== undefined) {
      user.firstName = firstName.trim();
    }

    if (lastName !== undefined) {
      user.lastName = lastName.trim();
    }

    if (phone !== undefined) {
      user.phone = phone.trim();
    }

    if (profilePhoto !== undefined) {
      user.profilePhoto = profilePhoto;
    }

    if (designation !== undefined) {
      user.designation = designation.trim();
    }

    if (specialization !== undefined) {
      user.specialization = specialization.trim();
    }

    if (certification !== undefined) {
      user.certification = certification.trim();
    }

    if (experience !== undefined) {
      user.experience = experience.trim();
    }

    if (bio !== undefined) {
      user.bio = bio.trim();
    }

    if (location !== undefined) {
      user.location = location.trim();
    }

    if (notificationPreferences !== undefined) {
      if (
        typeof notificationPreferences === "object" &&
        notificationPreferences !== null
      ) {
        user.notificationPreferences = {
          ...user.notificationPreferences?.toObject?.(),
          ...user.notificationPreferences,
          ...notificationPreferences,
        };
      }
    }

    await user.save();

    return sendUserResponse(res, user);
  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update profile.",
    });
  }
};
/*
|--------------------------------------------------------------------------
| REGISTER (public learners only)
|--------------------------------------------------------------------------
|
| POST /api/auth/register
|
| Creates a "user" (learner) account for course enrolment.
| SuperAdmin / Admin / Auditor accounts can never be created here.
|
*/
export const register = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, password } = req.body || {};

    const cleanFirst = String(firstName || "").trim();
    const cleanLast = String(lastName || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const pass = String(password || "");

    if (!cleanFirst || !cleanEmail || !pass) {
      return res.status(400).json({
        success: false,
        message: "First name, email and password are required.",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    }

    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters and contain letters and numbers.",
      });
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please log in.",
      });
    }

    const user = await User.create({
      firstName: cleanFirst,
      lastName: cleanLast,
      email: cleanEmail,
      phone: String(phone || "").trim(),
      password: pass,
      role: "user",
      status: "active",
      mustChangePassword: false,
    });

    const token = generateToken(user._id);
    return sendUserResponse(res, user, token, 201);
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Unable to create your account right now.",
    });
  }
};
