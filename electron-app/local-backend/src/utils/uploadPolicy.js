// Shared multer policy for every upload endpoint: bounded size, media only.
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GiB: covers long source videos

export const uploadPolicy = {
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (/^(video|audio)\//.test(file.mimetype)) return cb(null, true);
    const err = new Error('Only video or audio files can be uploaded');
    err.status = 400;
    cb(err);
  },
};
