import multer from 'multer';
import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/httpError.js';

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'La foto es muy pesada (máx. 15 MB)' : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'No encontrado' });
    if (err.code === 'P2002') return res.status(409).json({ error: 'Ya existe un registro con ese valor' });
    if (err.code === 'P2003') return res.status(409).json({ error: 'No se puede borrar: tiene elementos asociados' });
  }
  const known = err instanceof HttpError;
  const status = known ? err.status : err.status || 500;
  if (status >= 500) console.error(err);
  return res.status(status).json({
    // Solo se muestran los mensajes propios; los errores inesperados no filtran detalles internos.
    error: known || status < 500 ? err.message : 'Error interno del servidor',
    ...(err.details ? { details: err.details } : {}),
  });
}
