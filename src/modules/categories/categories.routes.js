import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { deleteImage, uploadImage } from '../../lib/cloudinary.js';
import { uniqueSlug } from '../../utils/slug.js';
import { zBool, zOptText, zId } from '../../utils/zod.js';
import { HttpError } from '../../utils/httpError.js';

const router = Router();

const baseSchema = z.object({
  name: z.string().trim().min(1, 'Ingresá un nombre').max(80),
  subtitle: zOptText(120),
  showOnHome: zBool.optional(),
});

router.get('/', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { order: 'asc' },
    include: { _count: { select: { products: true } } },
  });
  res.json(categories.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })));
});

router.post('/', upload.single('image'), validate(baseSchema), async (req, res) => {
  const last = await prisma.category.aggregate({ _max: { order: true } });
  const img = req.file ? await uploadImage(req.file.buffer, 'categorias') : null;
  const category = await prisma.category.create({
    data: {
      ...req.body,
      slug: await uniqueSlug(prisma.category, req.body.name),
      order: (last._max.order ?? -1) + 1,
      imageUrl: img?.url,
      imageId: img?.publicId,
    },
  });
  res.status(201).json(category);
});

router.patch('/order', validate(z.object({ ids: z.array(zId).min(1) })), async (req, res) => {
  await prisma.$transaction(req.body.ids.map((id, order) => prisma.category.update({ where: { id }, data: { order } })));
  res.json({ ok: true });
});

router.patch('/:id', upload.single('image'), validate(baseSchema.partial()), async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.category.findUniqueOrThrow({ where: { id } });
  const data = { ...req.body };
  if (data.name && data.name !== current.name) data.slug = await uniqueSlug(prisma.category, data.name, id);
  if (req.file) {
    const img = await uploadImage(req.file.buffer, 'categorias');
    data.imageUrl = img.url;
    data.imageId = img.publicId;
  }
  const category = await prisma.category.update({ where: { id }, data });
  if (req.file && current.imageId) await deleteImage(current.imageId);
  res.json(category);
});

router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const count = await prisma.product.count({ where: { categoryId: id } });
  if (count > 0) throw new HttpError(409, `No se puede borrar: tiene ${count} productos. Movelos a otra categoría primero.`);
  const deleted = await prisma.category.delete({ where: { id } });
  await deleteImage(deleted.imageId);
  res.json({ ok: true });
});

export default router;
