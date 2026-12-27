import { z } from 'zod';
import { HttpError } from '../utils/httpError.js';

z.config(z.locales.es());

/** Valida req[source] con un schema de zod y lo reemplaza por el resultado parseado. */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    return next(new HttpError(400, 'Revisá los datos ingresados', z.flattenError(result.error).fieldErrors));
  }
  if (source === 'query') req.validQuery = result.data;
  else req[source] = result.data;
  return next();
};
