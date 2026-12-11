// Las variables las carga el script de npm (dotenv -e .env.test / .env) o el hosting. No se lee .env acá a propósito.

const required = ['DATABASE_URL', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Falta la variable de entorno ${key}. Usá npm run dev (prueba) o npm run dev:prod (real), y revisá .env.test / .env`);
    process.exit(1);
  }
}

export const env = {
  port: Number(process.env.PORT) || 4000,
  isProd: process.env.NODE_ENV === 'production',
  frontendUrls: (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  publicSiteUrl: process.env.PUBLIC_SITE_URL || process.env.FRONTEND_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET,
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    folder: process.env.CLOUDINARY_FOLDER || 'schellhas',
  },
  ga4: {
    propertyId: process.env.GA4_PROPERTY_ID,
    credentials: process.env.GA4_CREDENTIALS_JSON,
  },
};
