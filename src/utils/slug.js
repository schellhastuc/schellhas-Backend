export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Devuelve un slug único para el modelo indicado (prisma delegate). */
export async function uniqueSlug(delegate, text, excludeId) {
  const base = slugify(text) || 'item';
  let slug = base;
  let i = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await delegate.findFirst({ where: { slug, ...(excludeId ? { NOT: { id: excludeId } } : {}) }, select: { id: true } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}
