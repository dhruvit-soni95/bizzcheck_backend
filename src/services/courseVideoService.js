
import fs from "fs";
import path from "path";
import mime from "mime-types";

const uploadRoot = path.resolve(process.cwd(), "uploads");
const courseVideoDirectory = path.join(uploadRoot, "courses");

fs.mkdirSync(courseVideoDirectory, { recursive: true });

const MAX_VIDEO_SIZE = 500 * 1024 * 1024;

const allowedVideoExtensions = [
  ".mp4",
  ".mpeg",
  ".webm",
  ".mov",
];

const allowedVideoMimeTypes = [
  "video/mp4",
  "video/mpeg",
  "video/webm",
  "video/quicktime",
  "application/octet-stream",
];

const sanitizeFileName = (value) => {
  return String(value || "course-video")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^\.+/, "")
    .toLowerCase() || "course-video";
};

const getSafeVideoPath = (video) => {
  if (!video) {
    throw new Error("Course video information is required.");
  }

  const storageKey =
    video.storageKey ||
    video.filePath ||
    video.path ||
    "";

  if (!storageKey) {
    throw new Error("Course video storage key is missing.");
  }

  const normalizedKey = String(storageKey)
    .replace(/\\/g, "/")
    .replace(/^\/+/, "");

  const filename = path.basename(normalizedKey);

  if (!filename || filename === "." || filename === "..") {
    throw new Error("Invalid course video storage key.");
  }

  const resolvedPath = path.resolve(
    courseVideoDirectory,
    filename
  );

  if (
    !resolvedPath.startsWith(`${courseVideoDirectory}${path.sep}`)
  ) {
    throw new Error("Invalid course video path.");
  }

  return resolvedPath;
};

export const getCourseVideoMetadata = (file) => {
  if (!file) {
    throw new Error("Uploaded video file is required.");
  }

  const extension = path.extname(
    file.originalname || file.filename || ""
  ).toLowerCase();

  if (!allowedVideoExtensions.includes(extension)) {
    throw new Error(
      "Unsupported course video format. Allowed formats are MP4, MPEG, WEBM, and MOV."
    );
  }

  if (
    file.mimetype &&
    !allowedVideoMimeTypes.includes(file.mimetype)
  ) {
    throw new Error("Invalid course video MIME type.");
  }

  if (file.size > MAX_VIDEO_SIZE) {
    throw new Error("Course video cannot exceed 500 MB.");
  }

  const filename = path.basename(file.filename || file.path || "");

  if (!filename) {
    throw new Error("Uploaded video filename is missing.");
  }

  return {
    provider: "local",
    assetId: filename,
    playbackId: null,
    storageKey: filename,
    originalFileName: path.basename(
      file.originalname || filename
    ),
    mimeType:
      file.mimetype ||
      mime.lookup(extension) ||
      "application/octet-stream",
    fileSize: Number(file.size || 0),
    durationSeconds: 0,
    isPrivate: true,
    processingStatus: "ready",
  };
};

export const getCourseVideoPath = (video) => {
  const videoPath = getSafeVideoPath(video);

  if (!fs.existsSync(videoPath)) {
    throw new Error("Course video file was not found.");
  }

  return videoPath;
};

export const streamCourseVideo = async (
  req,
  res,
  video
) => {
  let videoPath;

  try {
    videoPath = getCourseVideoPath(video);
  } catch (error) {
    return res.status(404).json({
      success: false,
      message: error.message,
    });
  }

  const stat = await fs.promises.stat(videoPath);
  const fileSize = stat.size;

  if (!fileSize) {
    return res.status(404).json({
      success: false,
      message: "Course video is empty.",
    });
  }

  const contentType =
    video.mimeType ||
    mime.lookup(videoPath) ||
    "application/octet-stream";

  const range = req.headers.range;

  res.setHeader("Content-Type", contentType);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!range) {
    res.setHeader("Content-Length", fileSize);
    res.status(200);

    const stream = fs.createReadStream(videoPath);

    stream.on("error", (error) => {
      console.error("[Course Video] Stream error:", error.message);

      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: "Unable to stream course video.",
        });
      } else {
        res.destroy(error);
      }
    });

    return stream.pipe(res);
  }

  const matches = /^bytes=(\d*)-(\d*)$/.exec(range);

  if (!matches) {
    res.setHeader("Content-Range", `bytes */${fileSize}`);

    return res.status(416).end();
  }

  let start;
  let end;

  if (matches[1] === "" && matches[2] !== "") {
    const suffixLength = Number(matches[2]);

    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      res.setHeader("Content-Range", `bytes */${fileSize}`);
      return res.status(416).end();
    }

    start = Math.max(fileSize - suffixLength, 0);
    end = fileSize - 1;
  } else {
    start = Number(matches[1]);
    end = matches[2] ? Number(matches[2]) : fileSize - 1;
  }

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    res.setHeader("Content-Range", `bytes */${fileSize}`);

    return res.status(416).end();
  }

  end = Math.min(end, fileSize - 1);

  const chunkSize = end - start + 1;

  res.writeHead(206, {
    "Content-Range": `bytes ${start}-${end}/${fileSize}`,
    "Accept-Ranges": "bytes",
    "Content-Length": chunkSize,
    "Content-Type": contentType,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  const stream = fs.createReadStream(videoPath, {
    start,
    end,
  });

  stream.on("error", (error) => {
    console.error("[Course Video] Range stream error:", error.message);

    if (!res.headersSent) {
      res.status(500).end();
    } else {
      res.destroy(error);
    }
  });

  return stream.pipe(res);
};

export const deleteCourseVideoFile = async (video) => {
  if (!video) {
    return {
      success: true,
      deleted: false,
    };
  }

  let videoPath;

  try {
    videoPath = getSafeVideoPath(video);
  } catch {
    return {
      success: true,
      deleted: false,
    };
  }

  try {
    await fs.promises.unlink(videoPath);

    return {
      success: true,
      deleted: true,
    };
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        success: true,
        deleted: false,
      };
    }

    throw error;
  }
};

export const deleteCourseVideoFiles = async (videos = []) => {
  const results = await Promise.allSettled(
    videos.map((video) => deleteCourseVideoFile(video))
  );

  return {
    success: results.every(
      (result) => result.status === "fulfilled"
    ),
    results,
  };
};

export const getCourseVideoMimeType = (video) => {
  if (video?.mimeType) {
    return video.mimeType;
  }

  const extension = path.extname(
    video?.originalFileName || video?.storageKey || ""
  );

  return mime.lookup(extension) || "application/octet-stream";
};

export default {
  getCourseVideoMetadata,
  getCourseVideoPath,
  streamCourseVideo,
  deleteCourseVideoFile,
  deleteCourseVideoFiles,
  getCourseVideoMimeType,
};
