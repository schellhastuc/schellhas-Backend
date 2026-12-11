/**
 * Datos iniciales: admin, sucursales y el banner inicial de la Portada.
 * Se puede correr varias veces: no duplica nada.
 */
// Variables: las carga el script (npm run db:seed → .env.test · npm run prod:seed → .env)
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // --- Admin ---
  const email = (process.env.ADMIN_EMAIL || 'admin@schellhas.com.ar').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('Definí ADMIN_PASSWORD en .env.test (o .env para producción) antes de correr el seed');
  const existing = await prisma.admin.findUnique({ where: { email } });
  if (!existing) {
    await prisma.admin.create({ data: { email, passwordHash: await bcrypt.hash(password, 12) } });
    console.log(`Admin creado: ${email}`);
  }

  // --- Sucursales ---
  const branches = [
    { key: 'centro', name: 'San Miguel de Tucumán', address: '24 de Septiembre 680', whatsapp: process.env.WHATSAPP_CENTRO || '5493810000000', order: 0 },
    { key: 'yerba-buena', name: 'Yerba Buena', address: 'Av. Solano Vera 25', whatsapp: process.env.WHATSAPP_YERBA_BUENA || '5493810000001', order: 1 },
  ];
  for (const b of branches) {
    await prisma.branch.upsert({ where: { key: b.key }, update: { whatsapp: b.whatsapp }, create: b });
  }

  // Portada inicial: un solo banner (editable desde el panel). Solo se carga si la portada está vacía.
  // Servicios, productos, categorías, promociones y opiniones NO se cargan: se crean desde el panel con datos reales.
  if ((await prisma.banner.count()) === 0) {
    await prisma.banner.create({
      data: {
        kicker: '140 años en Tucumán',
        title: 'Anteojos para ver bien y verte mejor',
        text: 'Mirá todos nuestros armazones, anteojos de sol y lentes de contacto. Consultanos directo por WhatsApp.',
        buttonText: 'Ver catálogo',
        buttonTarget: 'catalogo',
        order: 0,
      },
    });
  }

  console.log('Listo.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
