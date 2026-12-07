import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { deleteImage, uploadImage } from '../../lib/cloudinary.js';
import { zBool, zId, zOptText } from '../../utils/zod.js';

const router = Router();

const bannerSchema = z.object({
  kicker: zOptText(80),
  title: z.string().trim().min(1, 'Ingresá un título').max(120),
  text: zOptText(300),
  buttonText: zOptText(40),
  buttonTarget: z
    .string()
    .trim()
    .regex(/^(catalogo|promociones|servicios|whatsapp|categoria:[a-z0-9-]+|url:https?:\/\/.+)$/, 'Destino inválido')
    .optional(),
  visible: zBool.optional(),
});

router.get('/', async (_req, res) => {
  res.json(await prisma.banner.findMany({ orderBy: { order: 'asc' } }));
});

router.post('/', upload.single('image'), validate(bannerSchema), async (req, res) => {
  const last = await prisma.banner.aggregate({ _max: { order: true } });
  const img = req.file ? await uploadImage(req.file.buffer, 'portada') : null;
  const banner = await prisma.banner.create({
    data: { ...req.body, order: (last._max.order ?? -1) + 1, imageUrl: img?.url, imageId: img?.publicId },
  });
  res.status(201).json(banner);
});

router.patch('/order', validate(z.object({ ids: z.array(zId).min(1) })), async (req, res) => {
  await prisma.$transaction(req.body.ids.map((id, order) => prisma.banner.update({ where: { id }, data: { order } })));
  res.json({ ok: true });
});

router.patch('/:id', upload.single('image'), validate(bannerSchema.partial()), async (req, res) => {
  const id = Number(req.params.id);
  const current = await prisma.banner.findUniqueOrThrow({ where: { id } });
  const data = { ...req.body };
  if (req.file) {
    const img = await uploadImage(req.file.buffer, 'portada');
    data.imageUrl = img.url;
    data.imageId = img.publicId;
  }
  const banner = await prisma.banner.update({ where: { id }, data });
  if (req.file && current.imageId) await deleteImage(current.imageId);
  res.json(banner);
});

router.delete('/:id', async (req, res) => {
  const deleted = await prisma.banner.delete({ where: { id: Number(req.params.id) } });
  await deleteImage(deleted.imageId);
  res.json({ ok: true });
});

export default router;
