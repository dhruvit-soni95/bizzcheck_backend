import dotenv from "dotenv";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import User from "../models/User.js";

dotenv.config();

/*
|--------------------------------------------------------------------------
| BIZZCHECK ADMIN SEEDER
|--------------------------------------------------------------------------
|
| Creates the initial BizzCheck Superadmin account.
|
| IMPORTANT:
| - Password hashing is handled by User.js pre-save middleware.
| - Running this seeder multiple times will not create duplicates.
| - Existing users are NOT overwritten.
|
| Environment variables:
|
| ADMIN_NAME
| ADMIN_EMAIL
| ADMIN_PASSWORD
|
| Optional:
|
| ADMIN_FIRST_NAME
| ADMIN_LAST_NAME
|
|--------------------------------------------------------------------------
*/

/* =========================================================
   DEFAULT ADMIN DETAILS
========================================================= */

const DEFAULT_ADMIN_NAME =
  process.env.ADMIN_NAME ||
  "BizzCheck Superadmin";

const DEFAULT_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL ||
  "admin@bizcheck.in"
)
  .trim()
  .toLowerCase();

const DEFAULT_ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD ||
  "ChangeMe@123";

const DEFAULT_ADMIN_FIRST_NAME =
  process.env.ADMIN_FIRST_NAME ||
  "BizzCheck";

const DEFAULT_ADMIN_LAST_NAME =
  process.env.ADMIN_LAST_NAME ||
  "Admin";

/* =========================================================
   VALIDATE ENVIRONMENT
========================================================= */

const validateAdminConfiguration = () => {
  if (!DEFAULT_ADMIN_EMAIL) {
    throw new Error(
      "ADMIN_EMAIL is required."
    );
  }

  if (!DEFAULT_ADMIN_PASSWORD) {
    throw new Error(
      "ADMIN_PASSWORD is required."
    );
  }

  if (
    DEFAULT_ADMIN_PASSWORD.length < 8
  ) {
    throw new Error(
      "ADMIN_PASSWORD must contain at least 8 characters."
    );
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      DEFAULT_ADMIN_EMAIL
    )
  ) {
    throw new Error(
      "ADMIN_EMAIL is not a valid email address."
    );
  }
};

/* =========================================================
   CREATE SUPERADMIN
========================================================= */

const seedAdmin = async () => {
  try {
    validateAdminConfiguration();

    console.log(
      "\n========================================"
    );

    console.log(
      "       BIZZCHECK ADMIN SEEDER"
    );

    console.log(
      "========================================\n"
    );

    /*
    |--------------------------------------------------------------------------
    | CONNECT DATABASE
    |--------------------------------------------------------------------------
    */

    await connectDB();

    console.log(
      "✓ Database connected."
    );

    /*
    |--------------------------------------------------------------------------
    | CHECK EXISTING USER
    |--------------------------------------------------------------------------
    */

    const existingUser =
      await User.findOne({
        email: DEFAULT_ADMIN_EMAIL,
      }).select(
        "+password"
      );

    /*
    |--------------------------------------------------------------------------
    | EXISTING USER
    |--------------------------------------------------------------------------
    */

    if (existingUser) {
      console.log(
        `\n✓ User already exists: ${DEFAULT_ADMIN_EMAIL}`
      );

      console.log(
        `✓ Existing role: ${existingUser.role}`
      );

      console.log(
        `✓ Existing status: ${existingUser.status}`
      );

      /*
      |--------------------------------------------------------------------------
      | IMPORTANT
      |--------------------------------------------------------------------------
      |
      | Do not overwrite an existing user's password,
      | role, or account information.
      |
      */

      console.log(
        "\nNo changes were made."
      );

      return;
    }

    /*
    |--------------------------------------------------------------------------
    | CREATE SUPERADMIN
    |--------------------------------------------------------------------------
    */

    const admin = new User({
      firstName:
        DEFAULT_ADMIN_FIRST_NAME,

      lastName:
        DEFAULT_ADMIN_LAST_NAME,

      name:
        DEFAULT_ADMIN_NAME,

      email:
        DEFAULT_ADMIN_EMAIL,

      password:
        DEFAULT_ADMIN_PASSWORD,

      role:
        "superadmin",

      status:
        "active",

      isDeleted:
        false,

      notificationPreferences: {
        emailNotifications: true,
        systemNotifications: true,
        auditNotifications: true,
        paymentNotifications: true,
        certificateNotifications: true,
      },
    });

    /*
    |--------------------------------------------------------------------------
    | SAVE
    |--------------------------------------------------------------------------
    |
    | User.js handles password hashing through its pre-save hook.
    |
    */

    await admin.save();

    /*
    |--------------------------------------------------------------------------
    | SUCCESS
    |--------------------------------------------------------------------------
    */

    console.log(
      "\n✓ Superadmin created successfully."
    );

    console.log(
      "----------------------------------------"
    );

    console.log(
      `Name:     ${DEFAULT_ADMIN_NAME}`
    );

    console.log(
      `Email:    ${DEFAULT_ADMIN_EMAIL}`
    );

    console.log(
      "Role:     superadmin"
    );

    console.log(
      "Status:   active"
    );

    console.log(
      "----------------------------------------"
    );

    console.log(
      "\n⚠ IMPORTANT:"
    );

    console.log(
      "Change the default password before using this account in production."
    );

    console.log(
      "\n========================================\n"
    );
  } catch (error) {
    console.error(
      "\n========================================"
    );

    console.error(
      "       ADMIN SEEDER FAILED"
    );

    console.error(
      "========================================"
    );

    console.error(
      error.message
    );

    console.error("");

    process.exitCode = 1;
  } finally {
    /*
    |--------------------------------------------------------------------------
    | CLOSE DATABASE
    |--------------------------------------------------------------------------
    */

    try {
      await mongoose.connection.close();

      console.log(
        "✓ Database connection closed."
      );
    } catch (error) {
      console.error(
        "Failed to close database connection:",
        error.message
      );
    }
  }
};

/* =========================================================
   RUN SEEDER
========================================================= */

seedAdmin();