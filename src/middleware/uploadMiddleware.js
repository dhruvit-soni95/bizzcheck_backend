
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";

const uploadRoot = path.join(process.cwd(), "uploads");

const directories = {
  general: path.join(uploadRoot, "general"),
  restaurants: path.join(uploadRoot, "restaurants"),
  audits: path.join(uploadRoot, "audits"),
  evidence: path.join(uploadRoot, "evidence"),
  certificates: path.join(uploadRoot, "certificates"),
  reports: path.join(uploadRoot, "reports"),
  courses: path.join(uploadRoot, "courses"),
  services: path.join(uploadRoot, "services"),
  users: path.join(uploadRoot, "users"),
};

Object.values(directories).forEach((directory) => {
  fs.mkdirSync(directory, { recursive: true });
});

const imageMimeTypes = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

const videoMimeTypes = [
  "video/mp4",
  "video/mpeg",
  "video/webm",
  "video/quicktime",
];

const documentMimeTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "application/octet-stream",
];

const audioMimeTypes = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/webm",
];

const allowedExtensions = {
  image: [".jpg", ".jpeg", ".png", ".webp"],

  video: [".mp4", ".mpeg", ".webm", ".mov"],

  document: [
    ".pdf",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".txt",
    ".csv",
  ],

  audio: [".mp3", ".wav", ".ogg", ".webm"],
};

const ensureDirectory = (directory) => {
  fs.mkdirSync(directory, { recursive: true });
};

const sanitizeFileName = (fileName) => {
  const sanitized = String(fileName || "")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .toLowerCase();

  return sanitized || "file";
};

const getFileExtension = (file) => {
  return path.extname(file?.originalname || "").toLowerCase();
};

const createUploadError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isImageFile = (file) => {
  const extension = getFileExtension(file);

  return (
    allowedExtensions.image.includes(extension) &&
    (
      imageMimeTypes.includes(file.mimetype) ||
      file.mimetype === "application/octet-stream"
    )
  );
};

const isVideoFile = (file) => {
  const extension = getFileExtension(file);

  return (
    allowedExtensions.video.includes(extension) &&
    (
      videoMimeTypes.includes(file.mimetype) ||
      file.mimetype === "application/octet-stream"
    )
  );
};

const isDocumentFile = (file) => {
  const extension = getFileExtension(file);

  return (
    allowedExtensions.document.includes(extension) &&
    (
      documentMimeTypes.includes(file.mimetype) ||
      file.mimetype === "application/octet-stream"
    )
  );
};

const isAudioFile = (file) => {
  const extension = getFileExtension(file);

  return (
    allowedExtensions.audio.includes(extension) &&
    (
      audioMimeTypes.includes(file.mimetype) ||
      file.mimetype === "application/octet-stream"
    )
  );
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = req.uploadFolder || "general";
    const destination = directories[folder] || directories.general;

    ensureDirectory(destination);

    cb(null, destination);
  },

  filename: (req, file, cb) => {
    const extension = getFileExtension(file);

    const originalName = path.basename(
      file.originalname || "file",
      extension
    );

    const safeName = sanitizeFileName(originalName);

    const uniqueName = `${Date.now()}-${crypto.randomUUID()}-${safeName}${extension}`;

    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  if (
    isImageFile(file) ||
    isVideoFile(file) ||
    isDocumentFile(file) ||
    isAudioFile(file)
  ) {
    return cb(null, true);
  }

  return cb(
    createUploadError(
      `Unsupported file type: ${
        getFileExtension(file) || file.mimetype || "unknown"
      }.`
    )
  );
};

const imageFileFilter = (req, file, cb) => {
  if (isImageFile(file)) {
    return cb(null, true);
  }

  return cb(
    createUploadError(
      "Only JPG, JPEG, PNG, and WEBP images are allowed."
    )
  );
};

const videoFileFilter = (req, file, cb) => {
  if (isVideoFile(file)) {
    return cb(null, true);
  }

  return cb(
    createUploadError(
      "Only MP4, MPEG, WEBM, and MOV videos are allowed."
    )
  );
};

const documentFileFilter = (req, file, cb) => {
  if (isDocumentFile(file)) {
    return cb(null, true);
  }

  return cb(
    createUploadError(
      "Unsupported document type. Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, and CSV."
    )
  );
};

const createUploader = ({
  filter = fileFilter,
  fileSize = 50 * 1024 * 1024,
  files,
} = {}) => {
  const limits = {
    fileSize,
  };

  if (files) {
    limits.files = files;
  }

  return multer({
    storage,
    fileFilter: filter,
    limits,
  });
};

export const upload = createUploader({
  fileSize: 50 * 1024 * 1024,
});

export const uploadImage = createUploader({
  filter: imageFileFilter,
  fileSize: 10 * 1024 * 1024,
});

export const uploadVideo = createUploader({
  filter: videoFileFilter,
  fileSize: 100 * 1024 * 1024,
});

export const uploadDocument = createUploader({
  filter: documentFileFilter,
  fileSize: 25 * 1024 * 1024,
});

export const uploadAuditEvidence = createUploader({
  fileSize: 25 * 1024 * 1024,
  files: 20,
});

export const uploadEvidence = createUploader({
  fileSize: 100 * 1024 * 1024,
});

export const uploadEvidenceFiles = createUploader({
  fileSize: 100 * 1024 * 1024,
  files: 10,
});

export const uploadRestaurantDocuments = createUploader({
  filter: (req, file, cb) => {
    if (isDocumentFile(file) || isImageFile(file)) {
      return cb(null, true);
    }

    return cb(
      createUploadError(
        `Only PDF, Word, Excel, PowerPoint, TXT, CSV, JPG, JPEG, PNG, and WEBP files are allowed. Received: ${
          getFileExtension(file) || file.mimetype || "unknown"
        }.`
      )
    );
  },

  fileSize: 25 * 1024 * 1024,
  files: 10,
});

export const uploadCourseFile = createUploader({
  fileSize: 100 * 1024 * 1024,
});

export const uploadCourseVideo = createUploader({
  filter: videoFileFilter,
  fileSize: 500 * 1024 * 1024,
});

export const uploadCourseThumbnail = createUploader({
  filter: imageFileFilter,
  fileSize: 10 * 1024 * 1024,
});

export const uploadCourseResources = createUploader({
  filter: (req, file, cb) => {
    if (
      isDocumentFile(file) ||
      isImageFile(file) ||
      isAudioFile(file)
    ) {
      return cb(null, true);
    }

    return cb(
      createUploadError(
        "Course resources must be PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, JPG, PNG, WEBP, MP3, WAV, OGG, or WEBM files."
      )
    );
  },

  fileSize: 50 * 1024 * 1024,
  files: 20,
});

export const uploadProfileImage = createUploader({
  filter: imageFileFilter,
  fileSize: 5 * 1024 * 1024,
});

export const singleUpload = (fieldName = "file") => {
  return upload.single(fieldName);
};

export const multipleUpload = (fieldName = "files", maxCount = 10) => {
  return upload.array(fieldName, maxCount);
};

export const fieldsUpload = (fields) => {
  return upload.fields(fields);
};

export const setUploadFolder = (folder) => {
  return (req, res, next) => {
    if (!directories[folder]) {
      return res.status(400).json({
        success: false,
        message: "Invalid upload folder.",
      });
    }

    req.uploadFolder = folder;

    next();
  };
};

export const handleUploadError = (error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message:
          "File is too large. Please check the maximum allowed file size for this upload.",
      });
    }

    if (error.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        success: false,
        message:
          "Too many files uploaded. Please check the maximum allowed number of files.",
      });
    }

    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({
        success: false,
        message: `Unexpected file field: ${error.field || "unknown"}.`,
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message || "File upload failed.",
    });
  }

  if (error?.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message || "Invalid uploaded file.",
    });
  }

  return next(error);
};

export default upload;




























// // backend/src/middleware/uploadMiddleware.js

// import multer from "multer";
// import path from "path";
// import fs from "fs";

// /*
// |--------------------------------------------------------------------------
// | UPLOAD ROOT
// |--------------------------------------------------------------------------
// */

// const uploadRoot = path.join(
//   process.cwd(),
//   "uploads"
// );

// /*
// |--------------------------------------------------------------------------
// | UPLOAD DIRECTORIES
// |--------------------------------------------------------------------------
// */

// const directories = {
//   general: path.join(
//     uploadRoot,
//     "general"
//   ),

//   restaurants: path.join(
//     uploadRoot,
//     "restaurants"
//   ),

//   audits: path.join(
//     uploadRoot,
//     "audits"
//   ),

//   evidence: path.join(
//     uploadRoot,
//     "evidence"
//   ),

//   certificates: path.join(
//     uploadRoot,
//     "certificates"
//   ),

//   reports: path.join(
//     uploadRoot,
//     "reports"
//   ),

//   courses: path.join(
//     uploadRoot,
//     "courses"
//   ),

//   services: path.join(
//     uploadRoot,
//     "services"
//   ),

//   users: path.join(
//     uploadRoot,
//     "users"
//   ),
// };

// /*
// |--------------------------------------------------------------------------
// | CREATE DIRECTORIES
// |--------------------------------------------------------------------------
// */

// Object.values(directories).forEach((directory) => {
//   if (!fs.existsSync(directory)) {
//     fs.mkdirSync(directory, {
//       recursive: true,
//     });
//   }
// });

// /*
// |--------------------------------------------------------------------------
// | MIME TYPES
// |--------------------------------------------------------------------------
// */

// const imageMimeTypes = [
//   "image/jpeg",
//   "image/jpg",
//   "image/png",
//   "image/webp",
// ];

// const videoMimeTypes = [
//   "video/mp4",
//   "video/mpeg",
//   "video/webm",
//   "video/quicktime",
// ];

// const documentMimeTypes = [
//   "application/pdf",

//   "application/msword",

//   "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

//   "application/vnd.ms-excel",

//   "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

//   "application/vnd.ms-powerpoint",

//   "application/vnd.openxmlformats-officedocument.presentationml.presentation",

//   "text/plain",

//   "text/csv",

//   "application/octet-stream",
// ];

// const audioMimeTypes = [
//   "audio/mpeg",
//   "audio/mp3",
//   "audio/wav",
//   "audio/ogg",
//   "audio/webm",
// ];

// /*
// |--------------------------------------------------------------------------
// | EXTENSIONS
// |--------------------------------------------------------------------------
// */

// const allowedExtensions = {
//   image: [
//     ".jpg",
//     ".jpeg",
//     ".png",
//     ".webp",
//   ],

//   video: [
//     ".mp4",
//     ".mpeg",
//     ".webm",
//     ".mov",
//   ],

//   document: [
//     ".pdf",
//     ".doc",
//     ".docx",
//     ".xls",
//     ".xlsx",
//     ".ppt",
//     ".pptx",
//     ".txt",
//     ".csv",
//   ],

//   audio: [
//     ".mp3",
//     ".wav",
//     ".ogg",
//     ".webm",
//   ],
// };

// /*
// |--------------------------------------------------------------------------
// | HELPERS
// |--------------------------------------------------------------------------
// */

// const ensureDirectory = (directory) => {
//   if (!fs.existsSync(directory)) {
//     fs.mkdirSync(directory, {
//       recursive: true,
//     });
//   }
// };

// /*
// |--------------------------------------------------------------------------
// | SANITIZE FILE NAME
// |--------------------------------------------------------------------------
// */

// const sanitizeFileName = (fileName) => {
//   const sanitized = String(fileName || "")
//     .replace(/\s+/g, "-")
//     .replace(/[^a-zA-Z0-9._-]/g, "")
//     .replace(/-+/g, "-")
//     .replace(/^\.+/, "")
//     .toLowerCase();

//   return sanitized || "file";
// };

// /*
// |--------------------------------------------------------------------------
// | GET FILE EXTENSION
// |--------------------------------------------------------------------------
// */

// const getFileExtension = (file) => {
//   return path
//     .extname(file?.originalname || "")
//     .toLowerCase();
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK IMAGE
// |--------------------------------------------------------------------------
// */

// const isImageFile = (file) => {
//   const extension = getFileExtension(file);

//   return (
//     allowedExtensions.image.includes(
//       extension
//     ) &&
//     (
//       imageMimeTypes.includes(
//         file.mimetype
//       ) ||
//       file.mimetype ===
//         "application/octet-stream"
//     )
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK VIDEO
// |--------------------------------------------------------------------------
// */

// const isVideoFile = (file) => {
//   const extension = getFileExtension(file);

//   return (
//     allowedExtensions.video.includes(
//       extension
//     ) &&
//     (
//       videoMimeTypes.includes(
//         file.mimetype
//       ) ||
//       file.mimetype ===
//         "application/octet-stream"
//     )
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK DOCUMENT
// |--------------------------------------------------------------------------
// |
// | Document validation is extension-first.
// |
// | This allows browsers that report legitimate
// | documents as application/octet-stream.
// |
// |--------------------------------------------------------------------------
// */

// const isDocumentFile = (file) => {
//   const extension = getFileExtension(file);

//   return allowedExtensions.document.includes(
//     extension
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | CHECK AUDIO
// |--------------------------------------------------------------------------
// */

// const isAudioFile = (file) => {
//   const extension = getFileExtension(file);

//   return (
//     allowedExtensions.audio.includes(
//       extension
//     ) &&
//     (
//       audioMimeTypes.includes(
//         file.mimetype
//       ) ||
//       file.mimetype ===
//         "application/octet-stream"
//     )
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | STORAGE
// |--------------------------------------------------------------------------
// */

// const storage = multer.diskStorage({
//   destination: (
//     req,
//     file,
//     cb
//   ) => {
//     const folder =
//       req.uploadFolder ||
//       "general";

//     const destination =
//       directories[folder] ||
//       directories.general;

//     ensureDirectory(
//       destination
//     );

//     cb(
//       null,
//       destination
//     );
//   },

//   filename: (
//     req,
//     file,
//     cb
//   ) => {
//     const extension =
//       getFileExtension(file);

//     const originalName =
//       path.basename(
//         file.originalname ||
//           "file",
//         extension
//       );

//     const safeName =
//       sanitizeFileName(
//         originalName
//       );

//     const uniqueName =
//       `${Date.now()}-${Math.round(
//         Math.random() * 1e9
//       )}-${safeName}${extension}`;

//     cb(
//       null,
//       uniqueName
//     );
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | GENERAL FILE FILTER
// |--------------------------------------------------------------------------
// */

// const fileFilter = (
//   req,
//   file,
//   cb
// ) => {
//   /*
//    * Image
//    */

//   if (isImageFile(file)) {
//     return cb(
//       null,
//       true
//     );
//   }

//   /*
//    * Video
//    */

//   if (isVideoFile(file)) {
//     return cb(
//       null,
//       true
//     );
//   }

//   /*
//    * Document
//    */

//   if (isDocumentFile(file)) {
//     return cb(
//       null,
//       true
//     );
//   }

//   /*
//    * Audio
//    */

//   if (isAudioFile(file)) {
//     return cb(
//       null,
//       true
//     );
//   }

//   /*
//    * Reject
//    */

//   const extension =
//     getFileExtension(file);

//   const error =
//     new Error(
//       `Unsupported file type: ${
//         extension ||
//         file.mimetype ||
//         "unknown"
//       }.`
//     );

//   error.statusCode = 400;

//   return cb(
//     error
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | DEFAULT UPLOAD
// |--------------------------------------------------------------------------
// |
// | General-purpose upload middleware.
// |
// | Maximum:
// | 50 MB per file
// |
// |--------------------------------------------------------------------------
// */

// const defaultLimits = {
//   fileSize:
//     50 * 1024 * 1024,
// };

// export const upload = multer({
//   storage,
//   fileFilter,
//   limits: defaultLimits,
// });

// /*
// |--------------------------------------------------------------------------
// | IMAGE UPLOAD
// |--------------------------------------------------------------------------
// |
// | Maximum:
// | 10 MB per file
// |
// |--------------------------------------------------------------------------
// */

// export const uploadImage = multer({
//   storage,

//   fileFilter: (
//     req,
//     file,
//     cb
//   ) => {
//     if (isImageFile(file)) {
//       return cb(
//         null,
//         true
//       );
//     }

//     const error =
//       new Error(
//         "Only JPG, JPEG, PNG, and WEBP images are allowed."
//       );

//     error.statusCode = 400;

//     return cb(
//       error
//     );
//   },

//   limits: {
//     fileSize:
//       10 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | VIDEO UPLOAD
// |--------------------------------------------------------------------------
// |
// | Maximum:
// | 100 MB per file
// |
// |--------------------------------------------------------------------------
// */

// export const uploadVideo = multer({
//   storage,

//   fileFilter: (
//     req,
//     file,
//     cb
//   ) => {
//     if (isVideoFile(file)) {
//       return cb(
//         null,
//         true
//       );
//     }

//     const error =
//       new Error(
//         "Only MP4, MPEG, WEBM, and MOV videos are allowed."
//       );

//     error.statusCode = 400;

//     return cb(
//       error
//     );
//   },

//   limits: {
//     fileSize:
//       100 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | DOCUMENT UPLOAD
// |--------------------------------------------------------------------------
// |
// | Maximum:
// | 25 MB per file
// |
// |--------------------------------------------------------------------------
// */

// export const uploadDocument = multer({
//   storage,

//   fileFilter: (
//     req,
//     file,
//     cb
//   ) => {
//     if (isDocumentFile(file)) {
//       return cb(
//         null,
//         true
//       );
//     }

//     const error =
//       new Error(
//         "Unsupported document type. Allowed: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, and CSV."
//       );

//     error.statusCode = 400;

//     return cb(
//       error
//     );
//   },

//   limits: {
//     fileSize:
//       25 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | EVIDENCE UPLOAD
// |--------------------------------------------------------------------------
// |
// | Used by:
// |
// | POST /api/audits/:id/evidence
// |
// | Frontend field:
// |
// | files
// |
// | Allowed:
// |
// | Images
// | Videos
// | Documents
// | Audio
// |
// | Maximum:
// |
// | 25 MB per file
// | 20 files per request
// |
// |--------------------------------------------------------------------------
// */

// export const uploadAuditEvidence = multer({
//   storage,

//   fileFilter,

//   limits: {
//     fileSize:
//       25 * 1024 * 1024,

//     files: 20,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | LEGACY / GENERAL EVIDENCE UPLOAD
// |--------------------------------------------------------------------------
// |
// | Kept for compatibility with any existing
// | routes that may already use uploadEvidence.
// |
// | Maximum:
// | 100 MB per file
// |
// |--------------------------------------------------------------------------
// */

// export const uploadEvidence = multer({
//   storage,

//   fileFilter,

//   limits: {
//     fileSize:
//       100 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | MULTIPLE EVIDENCE FILES
// |--------------------------------------------------------------------------
// |
// | Existing generic evidence uploader.
// |
// | Maximum:
// | 100 MB per file
// | 10 files
// |
// |--------------------------------------------------------------------------
// */

// export const uploadEvidenceFiles = multer({
//   storage,

//   fileFilter,

//   limits: {
//     fileSize:
//       100 * 1024 * 1024,

//     files: 10,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | RESTAURANT DOCUMENTS
// |--------------------------------------------------------------------------
// |
// | Used by:
// |
// | POST /api/restaurants
// |
// | PUT /api/restaurants/:id
// |
// | Frontend field:
// |
// | documents
// |
// | Maximum:
// |
// | 25 MB per file
// | 10 files
// |
// |--------------------------------------------------------------------------
// */

// export const uploadRestaurantDocuments =
//   multer({
//     storage,

//     fileFilter: (
//       req,
//       file,
//       cb
//     ) => {
//       /*
//        * The restaurant form accepts supporting documents
//        * and image files such as JPG and PNG.
//        */

//       if (
//         isDocumentFile(file) ||
//         isImageFile(file)
//       ) {
//         return cb(
//           null,
//           true
//         );
//       }

//       const extension =
//         getFileExtension(file);

//       const error =
//         new Error(
//           `Only PDF, Word, Excel, PowerPoint, TXT, CSV, JPG, JPEG, PNG, and WEBP files are allowed. Received: ${
//             extension ||
//             file.mimetype ||
//             "unknown"
//           }.`
//         );

//       error.statusCode = 400;

//       return cb(
//         error
//       );
//     },

//     limits: {
//       fileSize:
//         25 * 1024 * 1024,

//       files: 10,
//     },
//   });

// /*
// |--------------------------------------------------------------------------
// | COURSE FILE UPLOAD
// |--------------------------------------------------------------------------
// */

// export const uploadCourseFile = multer({
//   storage,

//   fileFilter,

//   limits: {
//     fileSize:
//       100 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | PROFILE IMAGE
// |--------------------------------------------------------------------------
// |
// | Maximum:
// | 5 MB
// |
// |--------------------------------------------------------------------------
// */

// export const uploadProfileImage = multer({
//   storage,

//   fileFilter: (
//     req,
//     file,
//     cb
//   ) => {
//     if (isImageFile(file)) {
//       return cb(
//         null,
//         true
//       );
//     }

//     const error =
//       new Error(
//         "Only JPG, JPEG, PNG, and WEBP profile images are allowed."
//       );

//     error.statusCode = 400;

//     return cb(
//       error
//     );
//   },

//   limits: {
//     fileSize:
//       5 * 1024 * 1024,
//   },
// });

// /*
// |--------------------------------------------------------------------------
// | SINGLE FILE
// |--------------------------------------------------------------------------
// */

// export const singleUpload = (
//   fieldName = "file"
// ) => {
//   return upload.single(
//     fieldName
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | MULTIPLE FILES
// |--------------------------------------------------------------------------
// */

// export const multipleUpload = (
//   fieldName = "files",
//   maxCount = 10
// ) => {
//   return upload.array(
//     fieldName,
//     maxCount
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | MULTIPLE NAMED FIELDS
// |--------------------------------------------------------------------------
// */

// export const fieldsUpload = (
//   fields
// ) => {
//   return upload.fields(
//     fields
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | UPLOAD FOLDER MIDDLEWARE
// |--------------------------------------------------------------------------
// */

// export const setUploadFolder = (
//   folder
// ) => {
//   return (
//     req,
//     res,
//     next
//   ) => {
//     if (!directories[folder]) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Invalid upload folder.",
//       });
//     }

//     req.uploadFolder =
//       folder;

//     next();
//   };
// };

// /*
// |--------------------------------------------------------------------------
// | UPLOAD ERROR HANDLER
// |--------------------------------------------------------------------------
// */

// export const handleUploadError = (
//   error,
//   req,
//   res,
//   next
// ) => {
//   /*
//    * Multer error
//    */

//   if (
//     error instanceof
//     multer.MulterError
//   ) {
//     /*
//      * File too large
//      */

//     if (
//       error.code ===
//       "LIMIT_FILE_SIZE"
//     ) {
//       return res.status(413).json({
//         success: false,
//         message:
//           "File is too large. Please check the maximum allowed file size for this upload.",
//       });
//     }

//     /*
//      * Too many files
//      */

//     if (
//       error.code ===
//       "LIMIT_FILE_COUNT"
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           "Too many files uploaded. Please check the maximum allowed number of files.",
//       });
//     }

//     /*
//      * Unexpected field
//      */

//     if (
//       error.code ===
//       "LIMIT_UNEXPECTED_FILE"
//     ) {
//       return res.status(400).json({
//         success: false,
//         message:
//           `Unexpected file field: ${
//             error.field ||
//             "unknown"
//           }.`,
//       });
//     }

//     /*
//      * Other Multer errors
//      */

//     return res.status(400).json({
//       success: false,
//       message:
//         error.message ||
//         "File upload failed.",
//     });
//   }

//   /*
//    * Custom validation error
//    */

//   if (
//     error &&
//     error.statusCode
//   ) {
//     return res.status(
//       error.statusCode
//     ).json({
//       success: false,
//       message:
//         error.message ||
//         "Invalid uploaded file.",
//     });
//   }

//   /*
//    * Unknown error
//    */

//   return next(
//     error
//   );
// };

// /*
// |--------------------------------------------------------------------------
// | DEFAULT EXPORT
// |--------------------------------------------------------------------------
// */

// export default upload;
