/**
 * Datos iniciales: admin, sucursales y el contenido base de Portada y Servicios.
 * Se puede correr varias veces: no duplica nada.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // --- Admin ---
  const email = (process.env.ADMIN_EMAIL || 'admin@schellhas.com.ar').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error('Definí ADMIN_PASSWORD en .env antes de correr el seed');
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

  // Contenido inicial de Portada y Servicios (editable desde el panel). Solo se carga si está vacío.
  // Productos, categorías, promociones y opiniones NO se cargan: se crean desde el panel con datos reales.
  if ((await prisma.banner.count()) === 0) {
    // --- Portada ---
    await prisma.banner.createMany({
      data: [
        {
          kicker: '140 años en Tucumán',
          title: 'Anteojos para ver bien y verte mejor',
          text: 'Mirá todos nuestros armazones, anteojos de sol y lentes de contacto, y consultanos directo por WhatsApp.',
          buttonText: 'Ver catálogo',
          buttonTarget: 'catalogo',
          order: 0,
        },
        { title: 'Hasta 25% off en anteojos de sol', text: 'Aprovechá las promociones del mes.', buttonText: 'Ver promociones', buttonTarget: 'promociones', order: 1 },
        { title: 'Lentes de contacto: reposición rápida', text: 'Decinos la marca y graduación y te los preparamos.', buttonText: 'Consultar', buttonTarget: 'whatsapp', visible: false, order: 2 },
      ],
    });
  }

  if ((await prisma.service.count()) === 0) {
    // --- Servicios ---
    await prisma.service.createMany({
      data: [
        {
          title: 'Anteojos recetados',
          slug: 'anteojos-recetados',
          tag: 'Con tu receta',
          icon: 'file',
          summary: 'Traé tu receta y te armamos los anteojos con el cristal que necesitás.',
          description: 'Traé tu receta y te armamos los anteojos con el cristal que necesitás. Te ayudamos a elegir el armazón que mejor te queda.',
          bullets: ['Cristales monofocales y multifocales', 'Antirreflejo y filtro de luz azul', 'Gran variedad de armazones', 'Asesoramiento personalizado'],
          priceLabel: 'Según tu receta',
          note: 'Pasanos una foto de la receta por WhatsApp y te armamos el presupuesto.',
          order: 0,
        },
        {
          title: 'Lentes de contacto',
          slug: 'lentes-de-contacto',
          tag: 'Asesoramiento',
          icon: 'eye',
          summary: 'Asesoramiento y reposición de tus lentes y líquidos.',
          description: 'Te asesoramos para elegir los lentes de contacto adecuados y te ayudamos con la reposición de tus lentes y líquidos.',
          bullets: ['Lentes descartables', 'Líquidos y accesorios', 'Reposición de tus lentes', 'Te enseñamos a usarlos'],
          priceLabel: 'Consultar',
          note: 'Si ya usás lentes, decinos la marca y la graduación.',
          order: 1,
        },
        {
          title: 'Ajustes y reparaciones',
          slug: 'ajustes-y-reparaciones',
          tag: 'En el momento',
          icon: 'wrench',
          summary: 'Acomodamos y reparamos tus anteojos en el momento.',
          description: 'Acomodamos y reparamos tus anteojos en el momento, compres o no en nuestra óptica.',
          bullets: ['Ajuste de patillas y plaquetas', 'Cambio de tornillos', 'Limpieza de anteojos', 'Reparaciones de armazones'],
          priceLabel: 'Consultar',
          note: 'Acercate a cualquiera de los dos locales en el horario de atención.',
          order: 2,
        },
      ],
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
