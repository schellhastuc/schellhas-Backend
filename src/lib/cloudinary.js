import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const configured = Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

if (configured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

/**
 * Sube una imagen (buffer) a Cloudinary. Se achica sola: máx 1600px,
 * calidad y formato automáticos.
 */
export function uploadImage(buffer, subfolder = 'misc') {
  if (!configured) {
    return Promise.reject(new HttpError(503, 'Cloudinary no está configurado (ver .env)'));
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${env.cloudinary.folder}/${subfolder}`,
        resource_type: 'image',
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
        format: 'webp',
        quality: 'auto',
      },
      (err, result) => {
        if (!err) return resolve({ url: result.secure_url, publicId: result.public_id });
        console.error('Cloudinary:', err.message);
        const authError = err.http_code === 401 || err.http_code === 403;
        return reject(
          new HttpError(
            502,
            authError
              ? 'No se pudo subir la foto: las credenciales de Cloudinary no son válidas.'
              : 'No se pudo subir la foto a Cloudinary. Probá de nuevo en un rato.',
          ),
        );
      },
    );
    stream.end(buffer);
  });
}

export async function deleteImage(publicId) {
  if (!configured || !publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.warn('No se pudo borrar la imagen de Cloudinary', publicId, err.message);
  }
}
