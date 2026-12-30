import multer from 'multer';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        new AppError(
          'Invalid file type. Only JPG, PNG, and WebP images are allowed.',
          HTTP_STATUS.BAD_REQUEST
        )
      );
      return;
    }
    cb(null, true);
  },
});
