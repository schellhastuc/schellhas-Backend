import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { deleteImage, uploadImage } from '../../lib/cloudinary.js';
import { uniqueSlug } from '../../utils/slug.js';
import { zBool, zId, zJsonArray, zOptText } from '../../utils/zod.js';

const router = Router();

const serviceSchema = z.object({
  title: z.string().trim().min(1, 'Ingresá un título').max(80),
  tag: zOptText(40),
  icon: z.enum(['file', 'eye', 'wrench', 'glasses', 'sparkles']).optional(),
  summary: zOptText(200).refine((v) => !v || v.trim().split(/\s+/).filter(Boolean).length <= 15, 'El resumen puede tener hasta 15 palabras'),
  description: zOptText(1000),
  bullets: zJsonArray(z.string().trim().min(1).max(80), 12).optional(),
  priceLabel: z.string().trim().min(1).max(40).optional(),
  note: zOptText(200),
  visible: zBool.optional(),
});

router.get('/', async (_req, res) => {
  res.json(await prisma.service.findMany({ orderBy: { order: 'asc' } }));
});

router.post('/', upload.single('image'), validate(serviceSchema), async (req, res) => {
  const last = await prisma.service.aggregate({ _max: { order: true } });
  const img = req.file ? await uploadImage(req.file.buffer, 'servicios') : null;
  const service = await prisma.service.create({
    data: {
      ...req.body,
      bullets: req.body.bullets ?? [],
      slug: await uniqueSlug(prisma.service, req.body.title),
      order: (last._max.order ?? -1) + 1,
      imageUrl: img?.url,
      imageId: img?.publicId,
    },
  });
  res.status(201).json(service);
});

router.patch('/order', validate(z.object({ ids: z.array(zId).min(1) })), async (req, res) => {
  await prisma.$transaction(req.body.ids.map((id, order) => prisma.service.update({ where: { id }, data: { order } })));
  res.json({ ok: true });
});

router.patch('/:id', upload.single('image'), validate(serviceSchema.partial()), async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.service.findUniqueOrThrow({ where: { id } });
  const data = { ...req.body };
  if (data.title && data.title !== current.title) data.slug = await uniqueSlug(prisma.service, data.title, id);
  if (req.file) {
    const img = await uploadImage(req.file.buffer, 'servicios');
    data.imageUrl = img.url;
    data.imageId = img.publicId;
  }
  const service = await prisma.service.update({ where: { id }, data });
  if (req.file && current.imageId) await deleteImage(current.imageId);
  res.json(service);
});

router.delete('/:id', async (req, res) => {
  const deleted = await prisma.service.delete({ where: { id: Number(req.params.id) } });
  await deleteImage(deleted.imageId);
  res.json({ ok: true });
});

export default router;
