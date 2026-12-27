import multer from 'multer';
import { HttpError } from '../utils/httpError.js';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new HttpError(400, 'Solo se permiten imágenes'));
    return cb(null, true);
  },
});

/** Igual que `upload`, pero solo acepta JPG y PNG (portada). */
export const uploadJpgPng = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png'].includes(file.mimetype)) return cb(new HttpError(400, 'La imagen tiene que ser JPG o PNG'));
    return cb(null, true);
  },
});
