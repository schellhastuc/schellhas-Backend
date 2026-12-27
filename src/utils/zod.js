import { z } from 'zod';

// Helpers para campos que llegan como texto desde formularios multipart.
export const zBool = z.preprocess((v) => {
  if (v === 'true' || v === '1' || v === 'on') return true;
  if (v === 'false' || v === '0' || v === '') return false;
  return v;
}, z.boolean());

export const zId = z.coerce.number().int().positive();

export const zOptText = (max = 2000) =>
  z.preprocess((v) => (v === '' || v === 'null' ? null : v), z.string().trim().max(max).nullable().optional());

export const zJsonArray = (item, max = 50) =>
  z.preprocess((v) => {
    if (typeof v === 'string') {
      try {
        return JSON.parse(v);
      } catch {
        return v;
      }
    }
    return v;
  }, z.array(item).max(max));

export const idParam = z.object({ id: zId });
