
import mongoose from "mongoose";

const lessonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    type: {
      type: String,
      enum: ["video", "article", "pdf", "quiz", "other"],
      default: "video",
    },
    videoUrl: { type: String, trim: true, default: "" },
    video: {
      provider: {
        type: String,
        enum: ["local", "cloudinary", "cloudflare", "bunny", "s3", "external", null],
        default: null,
      },
      assetId: { type: String, trim: true, default: "" },
      playbackId: { type: String, trim: true, default: "" },
      storageKey: { type: String, trim: true, default: "" },
      originalFileName: { type: String, trim: true, default: "" },
      mimeType: { type: String, trim: true, default: "" },
      fileSize: { type: Number, default: 0, min: 0 },
      durationSeconds: { type: Number, default: 0, min: 0 },
      isPrivate: { type: Boolean, default: true },
      processingStatus: {
        type: String,
        enum: ["not_uploaded", "uploading", "processing", "ready", "failed"],
        default: "not_uploaded",
      },
    },
    content: { type: String, trim: true, default: "" },
    fileUrl: { type: String, trim: true, default: "" },
    durationMinutes: { type: Number, default: 0, min: 0 },
    isFreePreview: { type: Boolean, default: false },
    isRequired: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const moduleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    order: { type: Number, default: 0 },
    lessons: [lessonSchema],
  },
  { timestamps: true }
);

const courseSchema = new mongoose.Schema(
  {
    courseNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, index: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    shortTitle: { type: String, trim: true, default: "" },
    shortDescription: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    category: { type: String, trim: true, default: "", index: true },
    tags: [{ type: String, trim: true }],
    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced", "all"],
      default: "beginner",
      index: true,
    },
    type: {
      type: String,
      enum: ["free", "paid"],
      default: "free",
      index: true,
    },
    price: { type: Number, default: 0, min: 0 },
    originalPrice: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "INR", trim: true, uppercase: true },

    thumbnail: {
      url: { type: String, trim: true, default: "" },
      publicId: { type: String, trim: true, default: "" },
      alt: { type: String, trim: true, default: "" },
    },
    bannerImage: {
      url: { type: String, trim: true, default: "" },
      publicId: { type: String, trim: true, default: "" },
      alt: { type: String, trim: true, default: "" },
    },

    instructor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    instructorName: { type: String, trim: true, default: "" },
    instructorBio: { type: String, trim: true, default: "" },
    instructorImage: { type: String, trim: true, default: "" },

    modules: { type: [moduleSchema], default: [] },

    moduleCount: { type: Number, default: 0, min: 0 },
    lessonCount: { type: Number, default: 0, min: 0 },
    durationMinutes: { type: Number, default: 0, min: 0 },

    requirements: [{ type: String, trim: true }],
    learningOutcomes: [{ type: String, trim: true }],

    certificateAvailable: { type: Boolean, default: false },
    certificateName: { type: String, trim: true, default: "" },

    certificateSettings: {
      title: { type: String, trim: true, default: "Certificate of Completion" },
      subtitle: { type: String, trim: true, default: "" },
      organizationName: { type: String, trim: true, default: "Bizzcheck" },
      signatureName: { type: String, trim: true, default: "" },
      signatureTitle: { type: String, trim: true, default: "" },
      backgroundUrl: { type: String, trim: true, default: "" },
      logoUrl: { type: String, trim: true, default: "" },
      validityPeriodMonths: { type: Number, default: 0, min: 0 },
    },

    enrollmentEnabled: { type: Boolean, default: true },
    maxStudents: { type: Number, default: 0, min: 0 },
    enrollmentCount: { type: Number, default: 0, min: 0 },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },
    isFeatured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    publishedAt: { type: Date, default: null },

    metaTitle: { type: String, trim: true, default: "" },
    metaDescription: { type: String, trim: true, default: "" },
    keywords: [{ type: String, trim: true }],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    createdByName: { type: String, trim: true, default: "" },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedByName: { type: String, trim: true, default: "" },

    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

courseSchema.index({ status: 1, isActive: 1 });
courseSchema.index({ category: 1, status: 1 });
courseSchema.index({ isFeatured: 1, status: 1 });
courseSchema.index({ type: 1, status: 1 });
courseSchema.index({ level: 1, status: 1 });
courseSchema.index({ createdAt: -1 });

courseSchema.pre("save", function () {
  if (Array.isArray(this.modules)) {
    this.moduleCount = this.modules.length;

    let lessonCount = 0;
    let durationMinutes = 0;

    this.modules.forEach((module) => {
      if (Array.isArray(module.lessons)) {
        lessonCount += module.lessons.length;

        module.lessons.forEach((lesson) => {
          durationMinutes += Number(lesson.durationMinutes) || 0;

          if (
            lesson.video &&
            lesson.video.durationSeconds > 0 &&
            (!lesson.durationMinutes || lesson.durationMinutes === 0)
          ) {
            lesson.durationMinutes = Math.ceil(
              lesson.video.durationSeconds / 60
            );
          }
        });
      }
    });

    this.lessonCount = lessonCount;
    this.durationMinutes = durationMinutes;
  }

  if (this.type === "free") {
    this.price = 0;
  }

  if (this.status === "published" && !this.publishedAt) {
    this.publishedAt = new Date();
  }

  return;
});

const Course =
  mongoose.models.Course || mongoose.model("Course", courseSchema);

export default Course;




























// import mongoose from "mongoose";

// const courseSchema = new mongoose.Schema(
//   {
//     /*
//     |--------------------------------------------------------------------------
//     | COURSE IDENTIFICATION
//     |--------------------------------------------------------------------------
//     */

//     courseNumber: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       index: true,
//     },

//     title: {
//       type: String,
//       required: true,
//       trim: true,
//       index: true,
//     },

//     slug: {
//       type: String,
//       required: true,
//       unique: true,
//       trim: true,
//       lowercase: true,
//       index: true,
//     },

//     shortTitle: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE DESCRIPTION
//     |--------------------------------------------------------------------------
//     */

//     shortDescription: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     description: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE CATEGORY
//     |--------------------------------------------------------------------------
//     */

//     category: {
//       type: String,
//       trim: true,
//       default: "",
//       index: true,
//     },

//     tags: [
//       {
//         type: String,
//         trim: true,
//       },
//     ],

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE LEVEL
//     |--------------------------------------------------------------------------
//     */

//     level: {
//       type: String,
//       enum: [
//         "beginner",
//         "intermediate",
//         "advanced",
//         "all",
//       ],
//       default: "beginner",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE TYPE
//     |--------------------------------------------------------------------------
//     */

//     type: {
//       type: String,
//       enum: [
//         "free",
//         "paid",
//       ],
//       default: "free",
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PRICING
//     |--------------------------------------------------------------------------
//     */

//     price: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     originalPrice: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     currency: {
//       type: String,
//       default: "INR",
//       trim: true,
//       uppercase: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE IMAGE
//     |--------------------------------------------------------------------------
//     */

//     thumbnail: {
//       url: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       publicId: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       alt: {
//         type: String,
//         trim: true,
//         default: "",
//       },
//     },

//     bannerImage: {
//       url: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       publicId: {
//         type: String,
//         trim: true,
//         default: "",
//       },

//       alt: {
//         type: String,
//         trim: true,
//         default: "",
//       },
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | INSTRUCTOR
//     |--------------------------------------------------------------------------
//     */

//     instructor: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//       index: true,
//     },

//     instructorName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     instructorBio: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     instructorImage: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE CONTENT
//     |--------------------------------------------------------------------------
//     */

//     modules: [
//       {
//         title: {
//           type: String,
//           required: true,
//           trim: true,
//         },

//         description: {
//           type: String,
//           trim: true,
//           default: "",
//         },

//         order: {
//           type: Number,
//           default: 0,
//         },

//         lessons: [
//           {
//             title: {
//               type: String,
//               required: true,
//               trim: true,
//             },

//             description: {
//               type: String,
//               trim: true,
//               default: "",
//             },

//             type: {
//               type: String,
//               enum: [
//                 "video",
//                 "article",
//                 "pdf",
//                 "quiz",
//                 "other",
//               ],
//               default: "video",
//             },

//             videoUrl: {
//               type: String,
//               trim: true,
//               default: "",
//             },

//             content: {
//               type: String,
//               trim: true,
//               default: "",
//             },

//             fileUrl: {
//               type: String,
//               trim: true,
//               default: "",
//             },

//             durationMinutes: {
//               type: Number,
//               default: 0,
//               min: 0,
//             },

//             isFreePreview: {
//               type: Boolean,
//               default: false,
//             },

//             isRequired: {
//               type: Boolean,
//               default: true,
//             },

//             order: {
//               type: Number,
//               default: 0,
//             },
//           },
//         ],
//       },
//     ],

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE STATISTICS
//     |--------------------------------------------------------------------------
//     */

//     moduleCount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     lessonCount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     durationMinutes: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | REQUIREMENTS
//     |--------------------------------------------------------------------------
//     */

//     requirements: [
//       {
//         type: String,
//         trim: true,
//       },
//     ],

//     learningOutcomes: [
//       {
//         type: String,
//         trim: true,
//       },
//     ],

//     /*
//     |--------------------------------------------------------------------------
//     | CERTIFICATE
//     |--------------------------------------------------------------------------
//     */

//     certificateAvailable: {
//       type: Boolean,
//       default: false,
//     },

//     certificateName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | ENROLLMENT
//     |--------------------------------------------------------------------------
//     */

//     enrollmentEnabled: {
//       type: Boolean,
//       default: true,
//     },

//     maxStudents: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     enrollmentCount: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | COURSE STATUS
//     |--------------------------------------------------------------------------
//     */

//     status: {
//       type: String,
//       enum: [
//         "draft",
//         "published",
//         "archived",
//       ],
//       default: "draft",
//       index: true,
//     },

//     isFeatured: {
//       type: Boolean,
//       default: false,
//       index: true,
//     },

//     isActive: {
//       type: Boolean,
//       default: true,
//       index: true,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | PUBLISHING
//     |--------------------------------------------------------------------------
//     */

//     publishedAt: {
//       type: Date,
//       default: null,
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | SEO
//     |--------------------------------------------------------------------------
//     */

//     metaTitle: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     metaDescription: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     keywords: [
//       {
//         type: String,
//         trim: true,
//       },
//     ],

//     /*
//     |--------------------------------------------------------------------------
//     | CREATED BY
//     |--------------------------------------------------------------------------
//     */

//     createdBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//       index: true,
//     },

//     createdByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | UPDATED BY
//     |--------------------------------------------------------------------------
//     */

//     updatedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       default: null,
//     },

//     updatedByName: {
//       type: String,
//       trim: true,
//       default: "",
//     },

//     /*
//     |--------------------------------------------------------------------------
//     | EXTRA DATA
//     |--------------------------------------------------------------------------
//     */

//     metadata: {
//       type: mongoose.Schema.Types.Mixed,
//       default: {},
//     },
//   },
//   {
//     timestamps: true,
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | INDEXES
// |--------------------------------------------------------------------------
// */

// courseSchema.index({
//   status: 1,
//   isActive: 1,
// });

// courseSchema.index({
//   category: 1,
//   status: 1,
// });

// courseSchema.index({
//   isFeatured: 1,
//   status: 1,
// });

// courseSchema.index({
//   type: 1,
//   status: 1,
// });

// courseSchema.index({
//   level: 1,
//   status: 1,
// });

// courseSchema.index({
//   createdAt: -1,
// });

// /*
// |--------------------------------------------------------------------------
// | CALCULATE COURSE STATISTICS
// |--------------------------------------------------------------------------
// */

// courseSchema.pre(
//   "save",
//   function (next) {
//     if (
//       Array.isArray(this.modules)
//     ) {
//       this.moduleCount =
//         this.modules.length;

//       let lessons = 0;
//       let duration = 0;

//       this.modules.forEach(
//         (module) => {
//           if (
//             Array.isArray(
//               module.lessons
//             )
//           ) {
//             lessons +=
//               module.lessons.length;

//             module.lessons.forEach(
//               (lesson) => {
//                 duration +=
//                   Number(
//                     lesson.durationMinutes
//                   ) || 0;
//               }
//             );
//           }
//         }
//       );

//       this.lessonCount =
//         lessons;

//       this.durationMinutes =
//         duration;
//     }

//     /*
//      * Automatically set free courses
//      * to zero price.
//      */

//     if (this.type === "free") {
//       this.price = 0;
//     }

//     /*
//      * Automatically set published date.
//      */

//     if (
//       this.status === "published" &&
//       !this.publishedAt
//     ) {
//       this.publishedAt =
//         new Date();
//     }

//     next();
//   }
// );

// /*
// |--------------------------------------------------------------------------
// | MODEL
// |--------------------------------------------------------------------------
// */

// const Course =
//   mongoose.models.Course ||
//   mongoose.model(
//     "Course",
//     courseSchema
//   );

// export default Course;