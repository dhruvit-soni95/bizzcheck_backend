// Backend/src/models/User.js

import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const { Schema } = mongoose;

/*
|--------------------------------------------------------------------------
| User Schema
|--------------------------------------------------------------------------
|
| Roles:
|   - superadmin
|   - admin
|   - auditor
|
| There is NO public signup.
|
| Accounts are created internally:
|
|   SuperAdmin -> Admin
|   SuperAdmin -> Auditor
|   Admin      -> Auditor
|
|--------------------------------------------------------------------------
*/

const userSchema = new Schema(
  {
    // -----------------------------------------------------------------------
    // BASIC INFORMATION
    // -----------------------------------------------------------------------

    firstName: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "First name cannot exceed 50 characters"],
      validate: {
        validator: (value) => !value || value.trim().length >= 2,
        message: "First name must be at least 2 characters when provided",
      },
    },

    lastName: {
      type: String,
      trim: true,
      default: "",
      maxlength: [50, "Last name cannot exceed 50 characters"],
      validate: {
        validator: (value) => !value || value.trim().length >= 2,
        message: "Last name must be at least 2 characters when provided",
      },
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: undefined,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please enter a valid email address",
      ],
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    alternatePhone: {
      type: String,
      trim: true,
      default: "",
    },

    profilePhoto: {
      type: String,
      default: "",
    },

    // -----------------------------------------------------------------------
    // AUTHENTICATION
    // -----------------------------------------------------------------------

    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
      select: false,
    },

    // -----------------------------------------------------------------------
    // ROLE
    // -----------------------------------------------------------------------

    role: {
      type: String,
      required: [true, "User role is required"],
      enum: {
        values: ["superadmin", "admin", "auditor", "user"],
        message: "Invalid user role",
      },
      default: "auditor",
      index: true,
    },

    // -----------------------------------------------------------------------
    // ACCOUNT STATUS
    // -----------------------------------------------------------------------

    status: {
      type: String,
      enum: {
        values: ["active", "inactive", "blocked"],
        message: "Invalid account status",
      },
      default: "active",
      index: true,
    },

    // -----------------------------------------------------------------------
    // AUDITOR INFORMATION
    // -----------------------------------------------------------------------

    auditorId: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
      index: true,
    },

    designation: {
      type: String,
      trim: true,
      default: "",
    },

    specialization: {
      type: String,
      trim: true,
      default: "",
    },

    certification: {
      type: String,
      trim: true,
      default: "",
    },

    experience: {
      type: String,
      trim: true,
      default: "",
    },

    bio: {
      type: String,
      trim: true,
      maxlength: [
        1000,
        "Bio cannot exceed 1000 characters",
      ],
      default: "",
    },

    location: {
      type: String,
      trim: true,
      default: "",
    },

    // -----------------------------------------------------------------------
    // ACCOUNT CREATION / OWNERSHIP
    // -----------------------------------------------------------------------

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // -----------------------------------------------------------------------
    // LOGIN INFORMATION
    // -----------------------------------------------------------------------

    lastLoginAt: {
      type: Date,
      default: null,
    },

    lastLoginIp: {
      type: String,
      default: "",
    },

    // -----------------------------------------------------------------------
    // PASSWORD MANAGEMENT
    // -----------------------------------------------------------------------

    passwordChangedAt: {
      type: Date,
      default: null,
    },

    passwordResetToken: {
      type: String,
      default: null,
      select: false,
    },

    passwordResetExpires: {
      type: Date,
      default: null,
      select: false,
    },

    // -----------------------------------------------------------------------
    // ACCOUNT SECURITY
    // -----------------------------------------------------------------------

    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    lockedUntil: {
      type: Date,
      default: null,
    },

    // -----------------------------------------------------------------------
    // EMAIL / ACCOUNT VERIFICATION
    // -----------------------------------------------------------------------

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    // -----------------------------------------------------------------------
    // TEMPORARY PASSWORD
    // -----------------------------------------------------------------------

    mustChangePassword: {
      type: Boolean,
      default: false,
    },

    // -----------------------------------------------------------------------
    // NOTIFICATION SETTINGS
    // -----------------------------------------------------------------------

    notificationPreferences: {
      email: {
        type: Boolean,
        default: true,
      },

      auditAssignments: {
        type: Boolean,
        default: true,
      },

      auditReminders: {
        type: Boolean,
        default: true,
      },

      correctiveActions: {
        type: Boolean,
        default: true,
      },

      systemNotifications: {
        type: Boolean,
        default: true,
      },

      reports: { type: Boolean, default: true },
      certificates: { type: Boolean, default: true },
      payments: { type: Boolean, default: true },
    },

    // -----------------------------------------------------------------------
    // SOFT DELETE
    // -----------------------------------------------------------------------

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

/*
|--------------------------------------------------------------------------
| INDEXES
|--------------------------------------------------------------------------
*/
/*
 * One email can belong to only one active account.
 * Soft-deleted users retain their historical email but release it.
 */
userSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: {
      isDeleted: false,
      email: { $type: "string" },
    },
    name: "active_email_unique",
  }
);


/*
 * Role + status
 */
userSchema.index({
  role: 1,
  status: 1,
});

/*
 * Created by
 *
 * This is the ONLY createdBy index.
 */
userSchema.index({
  createdBy: 1,
});

/*
 * Role + deleted status
 */
userSchema.index({
  role: 1,
  isDeleted: 1,
});

/*
 * Status + deleted status
 */
userSchema.index({
  status: 1,
  isDeleted: 1,
});

/*
|--------------------------------------------------------------------------
| VIRTUAL: FULL NAME
|--------------------------------------------------------------------------
*/

userSchema.virtual("fullName").get(function () {
  return `${this.firstName || ""} ${this.lastName || ""}`.trim();
});

/*
|--------------------------------------------------------------------------
| PASSWORD HASHING
|--------------------------------------------------------------------------
|
| IMPORTANT:
| This uses modern async Mongoose middleware.
|
| Do NOT use `next` here.
|
|--------------------------------------------------------------------------
*/

userSchema.pre("save", async function () {
  /*
   * Password has not changed.
   *
   * Nothing needs to be done.
   */
  if (!this.isModified("password")) {
    return;
  }

  /*
   * Generate bcrypt salt.
   */
  const salt = await bcrypt.genSalt(12);

  /*
   * Hash password.
   */
  this.password = await bcrypt.hash(
    this.password,
    salt
  );

  /*
   * Set passwordChangedAt only when
   * an existing account changes its password.
   *
   * We don't set this during initial creation.
   */
  if (!this.isNew) {
    this.passwordChangedAt = new Date();
  }
});

/*
|--------------------------------------------------------------------------
| COMPARE PASSWORD
|--------------------------------------------------------------------------
*/

userSchema.methods.comparePassword = async function (
  candidatePassword
) {
  if (!candidatePassword || !this.password) {
    return false;
  }

  return bcrypt.compare(
    candidatePassword,
    this.password
  );
};

/*
|--------------------------------------------------------------------------
| CHECK ACCOUNT LOCK
|--------------------------------------------------------------------------
*/

userSchema.methods.isLocked = function () {
  if (!this.lockedUntil) {
    return false;
  }

  return (
    this.lockedUntil.getTime() >
    Date.now()
  );
};

/*
|--------------------------------------------------------------------------
| CHECK ACTIVE ACCOUNT
|--------------------------------------------------------------------------
*/

userSchema.methods.isActive = function () {
  return (
    this.status === "active" &&
    !this.isDeleted
  );
};

/*
|--------------------------------------------------------------------------
| ROLE CHECKS
|--------------------------------------------------------------------------
*/

userSchema.methods.isSuperAdmin = function () {
  return this.role === "superadmin";
};

userSchema.methods.isAdmin = function () {
  return this.role === "admin";
};

userSchema.methods.isAuditor = function () {
  return this.role === "auditor";
};

/*
|--------------------------------------------------------------------------
| GENERIC ROLE CHECK
|--------------------------------------------------------------------------
*/

userSchema.methods.hasRole = function (
  role
) {
  return this.role === role;
};

userSchema.methods.hasAnyRole = function (
  roles = []
) {
  return roles.includes(this.role);
};

/*
|--------------------------------------------------------------------------
| LOGIN FAILURE
|--------------------------------------------------------------------------
*/

userSchema.methods.registerFailedLogin =
  async function () {
    this.failedLoginAttempts += 1;

    /*
     * Lock account after 5 failed attempts.
     *
     * Account remains locked for 15 minutes.
     */
    if (
      this.failedLoginAttempts >= 5
    ) {
      this.lockedUntil = new Date(
        Date.now() +
          15 * 60 * 1000
      );
    }

    await this.save({
      validateBeforeSave: false,
    });
  };

/*
|--------------------------------------------------------------------------
| RESET LOGIN ATTEMPTS
|--------------------------------------------------------------------------
*/

userSchema.methods.resetLoginAttempts =
  async function () {
    this.failedLoginAttempts = 0;
    this.lockedUntil = null;

    await this.save({
      validateBeforeSave: false,
    });
  };

/*
|--------------------------------------------------------------------------
| UPDATE LAST LOGIN
|--------------------------------------------------------------------------
*/

userSchema.methods.updateLastLogin =
  async function (
    ipAddress = ""
  ) {
    this.lastLoginAt = new Date();

    this.lastLoginIp =
      ipAddress || "";

    this.failedLoginAttempts = 0;
    this.lockedUntil = null;

    await this.save({
      validateBeforeSave: false,
    });
  };

/*
|--------------------------------------------------------------------------
| SAFE USER OBJECT
|--------------------------------------------------------------------------
|
| This object is specifically used when returning
| users to the frontend.
|
|--------------------------------------------------------------------------
*/

userSchema.methods.toSafeObject =
  function () {
    return {
      id: this._id,

      firstName: this.firstName,
      lastName: this.lastName,
      fullName: this.fullName,

      email: this.email,
      phone: this.phone,
      alternatePhone: this.alternatePhone,
      profilePhoto: this.profilePhoto,

      role: this.role,
      status: this.status,

      auditorId: this.auditorId,
      designation: this.designation,
      specialization: this.specialization,
      certification: this.certification,
      experience: this.experience,
      bio: this.bio,
      location: this.location,

      isEmailVerified:
        this.isEmailVerified,

      mustChangePassword:
        this.mustChangePassword,

      lastLoginAt:
        this.lastLoginAt,

      notificationPreferences:
        this.notificationPreferences,

      createdBy:
        this.createdBy,

      createdAt:
        this.createdAt,

      updatedAt:
        this.updatedAt,
    };
  };

/*
|--------------------------------------------------------------------------
| JSON TRANSFORM
|--------------------------------------------------------------------------
|
| Ensures sensitive authentication/security fields
| are never returned accidentally when sending a
| User document as JSON.
|
|--------------------------------------------------------------------------
*/

userSchema.set("toJSON", {
  virtuals: true,

  transform: function (doc, ret) {
    delete ret.password;

    delete ret.passwordResetToken;
    delete ret.passwordResetExpires;

    delete ret.failedLoginAttempts;
    delete ret.lockedUntil;

    delete ret.lastLoginIp;

    return ret;
  },
});

/*
|--------------------------------------------------------------------------
| EXPORT MODEL
|--------------------------------------------------------------------------
*/

const User =
  mongoose.models.User ||
  mongoose.model("User", userSchema);

export default User;
























// // Backend/src/models/User.js

// import mongoose from "mongoose";
// import bcrypt from "bcryptjs";

// const { Schema } = mongoose;

// /*
// |--------------------------------------------------------------------------
// | User Schema
// |--------------------------------------------------------------------------
// |
// | Roles:
// |   - superadmin
// |   - admin
// |   - auditor
// |
// | There is NO public signup.
// |
// | Accounts are created internally:
// |
// |   SuperAdmin -> Admin
// |   SuperAdmin -> Auditor
// |   Admin      -> Auditor
// |
// |--------------------------------------------------------------------------
// */

// const userSchema = new Schema(
//   {
//     // -----------------------------------------------------------------------
//     // BASIC INFORMATION
//     // -----------------------------------------------------------------------

//     firstName: {
//       type: String,
//       required: [true, "First name is required"],
//       trim: true,
//       minlength: [2, "First name must be at least 2 characters"],
//       maxlength: [50, "First name cannot exceed 50 characters"],
//     },

//     lastName: {
//       type: String,
//       required: [true, "Last name is required"],
//       trim: true,
//       minlength: [2, "Last name must be at least 2 characters"],
//       maxlength: [50, "Last name cannot exceed 50 characters"],
//     },

//     email: {
//       type: String,
//       required: [true, "Email is required"],
//       unique: true,
//       lowercase: true,
//       trim: true,
//       index: true,
//       match: [
//         /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
//         "Please enter a valid email address",
//       ],
//     },

//     phone: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     alternatePhone: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     profilePhoto: {
//       type: String,
//       default: "",
//     },

//     // -----------------------------------------------------------------------
//     // AUTHENTICATION
//     // -----------------------------------------------------------------------

//     password: {
//       type: String,
//       required: [true, "Password is required"],
//       minlength: [8, "Password must be at least 8 characters"],
//       select: false,
//     },

//     // -----------------------------------------------------------------------
//     // ROLE
//     // -----------------------------------------------------------------------

//     role: {
//       type: String,
//       required: [true, "User role is required"],
//       enum: {
//         values: ["superadmin", "admin", "auditor"],
//         message: "Invalid user role",
//       },
//       default: "auditor",
//       index: true,
//     },

//     // -----------------------------------------------------------------------
//     // ACCOUNT STATUS
//     // -----------------------------------------------------------------------

//     status: {
//       type: String,
//       enum: {
//         values: ["active", "inactive", "blocked"],
//         message: "Invalid account status",
//       },
//       default: "active",
//       index: true,
//     },

//     // -----------------------------------------------------------------------
//     // AUDITOR INFORMATION
//     // -----------------------------------------------------------------------

//     auditorId: {
//       type: String,
//       trim: true,
//       uppercase: true,
//       unique: true,
//       sparse: true,
//       index: true,
//     },

//     designation: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     specialization: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     certification: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     experience: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     bio: {
//       type: String,
//       trim: true,
//       maxlength: [
//         1000,
//         "Bio cannot exceed 1000 characters",
//       ],
//       default: "",
//     },

//     location: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     // -----------------------------------------------------------------------
//     // ACCOUNT CREATION / OWNERSHIP
//     // -----------------------------------------------------------------------

//     createdBy: {
//       type: Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     // -----------------------------------------------------------------------
//     // LOGIN INFORMATION
//     // -----------------------------------------------------------------------

//     lastLoginAt: {
//       type: Date,
//       default: null,
//     },

//     lastLoginIp: {
//       type: String,
//       default: "",
//     },

//     // -----------------------------------------------------------------------
//     // PASSWORD MANAGEMENT
//     // -----------------------------------------------------------------------

//     passwordChangedAt: {
//       type: Date,
//       default: null,
//     },

//     passwordResetToken: {
//       type: String,
//       default: null,
//       select: false,
//     },

//     passwordResetExpires: {
//       type: Date,
//       default: null,
//       select: false,
//     },

//     // -----------------------------------------------------------------------
//     // ACCOUNT SECURITY
//     // -----------------------------------------------------------------------

//     failedLoginAttempts: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     lockedUntil: {
//       type: Date,
//       default: null,
//     },

//     // -----------------------------------------------------------------------
//     // EMAIL / ACCOUNT VERIFICATION
//     // -----------------------------------------------------------------------

//     isEmailVerified: {
//       type: Boolean,
//       default: false,
//     },

//     emailVerifiedAt: {
//       type: Date,
//       default: null,
//     },

//     // -----------------------------------------------------------------------
//     // TEMPORARY PASSWORD
//     // -----------------------------------------------------------------------

//     mustChangePassword: {
//       type: Boolean,
//       default: false,
//     },

//     // -----------------------------------------------------------------------
//     // NOTIFICATION SETTINGS
//     // -----------------------------------------------------------------------

//     notificationPreferences: {
//       email: {
//         type: Boolean,
//         default: true,
//       },

//       auditAssignments: {
//         type: Boolean,
//         default: true,
//       },

//       auditReminders: {
//         type: Boolean,
//         default: true,
//       },

//       correctiveActions: {
//         type: Boolean,
//         default: true,
//       },

//       systemNotifications: {
//         type: Boolean,
//         default: true,
//       },
//     },

//     // -----------------------------------------------------------------------
//     // SOFT DELETE
//     // -----------------------------------------------------------------------

//     isDeleted: {
//       type: Boolean,
//       default: false,
//       index: true,
//     },

//     deletedAt: {
//       type: Date,
//       default: null,
//     },
//   },
//   {
//     timestamps: true,
//     versionKey: false,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | INDEXES
// |--------------------------------------------------------------------------
// */

// /*
//  * Role + status
//  */
// userSchema.index({
//   role: 1,
//   status: 1,
// });

// /*
//  * Created by
//  *
//  * This is the ONLY createdBy index.
//  */
// userSchema.index({
//   createdBy: 1,
// });

// /*
//  * Role + deleted status
//  */
// userSchema.index({
//   role: 1,
//   isDeleted: 1,
// });

// /*
//  * Status + deleted status
//  */
// userSchema.index({
//   status: 1,
//   isDeleted: 1,
// });

// /*
// |--------------------------------------------------------------------------
// | VIRTUAL: FULL NAME
// |--------------------------------------------------------------------------
// */

// userSchema.virtual("fullName").get(function () {
//   return `${this.firstName} ${this.lastName}`.trim();
// });

// /*
// |--------------------------------------------------------------------------
// | PASSWORD HASHING
// |--------------------------------------------------------------------------
// |
// | IMPORTANT:
// | This uses modern async Mongoose middleware.
// |
// | Do NOT use `next` here.
// |
// |--------------------------------------------------------------------------
// */

// userSchema.pre("save", async function () {
//   /*
//    * Password has not changed.
//    *
//    * Nothing needs to be done.
//    */
//   if (!this.isModified("password")) {
//     return;
//   }

//   /*
//    * Generate bcrypt salt.
//    */
//   const salt = await bcrypt.genSalt(12);

//   /*
//    * Hash password.
//    */
//   this.password = await bcrypt.hash(
//     this.password,
//     salt
//   );

//   /*
//    * Set passwordChangedAt only when
//    * an existing account changes its password.
//    *
//    * We don't set this during initial creation.
//    */
//   if (!this.isNew) {
//     this.passwordChangedAt = new Date();
//   }
// });

// /*
// |--------------------------------------------------------------------------
// | COMPARE PASSWORD
// |--------------------------------------------------------------------------
// */

// userSchema.methods.comparePassword = async function (
//   candidatePassword
// ) {
//   if (!candidatePassword || !this.password) {
//     return false;
//   }

//   return bcrypt.compare(
//     candidatePassword,
//     this.password
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK ACCOUNT LOCK
// |--------------------------------------------------------------------------
// */

// userSchema.methods.isLocked = function () {
//   if (!this.lockedUntil) {
//     return false;
//   }

//   return (
//     this.lockedUntil.getTime() >
//     Date.now()
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK ACTIVE ACCOUNT
// |--------------------------------------------------------------------------
// */

// userSchema.methods.isActive = function () {
//   return (
//     this.status === "active" &&
//     !this.isDeleted
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | ROLE CHECKS
// |--------------------------------------------------------------------------
// */

// userSchema.methods.isSuperAdmin = function () {
//   return this.role === "superadmin";
// };

// userSchema.methods.isAdmin = function () {
//   return this.role === "admin";
// };

// userSchema.methods.isAuditor = function () {
//   return this.role === "auditor";
// };

// /*
// |--------------------------------------------------------------------------
// | GENERIC ROLE CHECK
// |--------------------------------------------------------------------------
// */

// userSchema.methods.hasRole = function (
//   role
// ) {
//   return this.role === role;
// };

// userSchema.methods.hasAnyRole = function (
//   roles = []
// ) {
//   return roles.includes(this.role);
// };

// /*
// |--------------------------------------------------------------------------
// | LOGIN FAILURE
// |--------------------------------------------------------------------------
// */

// userSchema.methods.registerFailedLogin =
//   async function () {
//     this.failedLoginAttempts += 1;

//     /*
//      * Lock account after 5 failed attempts.
//      *
//      * Account remains locked for 15 minutes.
//      */
//     if (
//       this.failedLoginAttempts >= 5
//     ) {
//       this.lockedUntil = new Date(
//         Date.now() +
//           15 * 60 * 1000
//       );
//     }

//     await this.save({
//       validateBeforeSave: false,
//     });
//   };

// /*
// |--------------------------------------------------------------------------
// | RESET LOGIN ATTEMPTS
// |--------------------------------------------------------------------------
// */

// userSchema.methods.resetLoginAttempts =
//   async function () {
//     this.failedLoginAttempts = 0;
//     this.lockedUntil = null;

//     await this.save({
//       validateBeforeSave: false,
//     });
//   };

// /*
// |--------------------------------------------------------------------------
// | UPDATE LAST LOGIN
// |--------------------------------------------------------------------------
// */

// userSchema.methods.updateLastLogin =
//   async function (
//     ipAddress = ""
//   ) {
//     this.lastLoginAt = new Date();

//     this.lastLoginIp =
//       ipAddress || "";

//     this.failedLoginAttempts = 0;
//     this.lockedUntil = null;

//     await this.save({
//       validateBeforeSave: false,
//     });
//   };

// /*
// |--------------------------------------------------------------------------
// | SAFE USER OBJECT
// |--------------------------------------------------------------------------
// |
// | This object is specifically used when returning
// | users to the frontend.
// |
// |--------------------------------------------------------------------------
// */

// userSchema.methods.toSafeObject =
//   function () {
//     return {
//       id: this._id,

//       firstName: this.firstName,
//       lastName: this.lastName,
//       fullName: this.fullName,

//       email: this.email,
//       phone: this.phone,
//       alternatePhone: this.alternatePhone,
//       profilePhoto: this.profilePhoto,

//       role: this.role,
//       status: this.status,

//       auditorId: this.auditorId,
//       designation: this.designation,
//       specialization: this.specialization,
//       certification: this.certification,
//       experience: this.experience,
//       bio: this.bio,
//       location: this.location,

//       isEmailVerified:
//         this.isEmailVerified,

//       mustChangePassword:
//         this.mustChangePassword,

//       lastLoginAt:
//         this.lastLoginAt,

//       notificationPreferences:
//         this.notificationPreferences,

//       createdBy:
//         this.createdBy,

//       createdAt:
//         this.createdAt,

//       updatedAt:
//         this.updatedAt,
//     };
//   };

// /*
// |--------------------------------------------------------------------------
// | JSON TRANSFORM
// |--------------------------------------------------------------------------
// |
// | Ensures sensitive authentication/security fields
// | are never returned accidentally when sending a
// | User document as JSON.
// |
// |--------------------------------------------------------------------------
// */

// userSchema.set("toJSON", {
//   virtuals: true,

//   transform: function (doc, ret) {
//     delete ret.password;

//     delete ret.passwordResetToken;
//     delete ret.passwordResetExpires;

//     delete ret.failedLoginAttempts;
//     delete ret.lockedUntil;

//     delete ret.lastLoginIp;

//     return ret;
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | EXPORT MODEL
// |--------------------------------------------------------------------------
// */

// const User =
//   mongoose.models.User ||
//   mongoose.model("User", userSchema);

// export default User;