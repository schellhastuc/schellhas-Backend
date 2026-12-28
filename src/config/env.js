// Las variables las carga el script de npm (dotenv -e .env.test / .env) o el hosting. No se lee .env acá a propósito.

const required = ['DATABASE_URL', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Falta la variable de entorno ${key}. Usá npm run dev (prueba) o npm run dev:prod (real), y revisá .env.test / .env`);
    process.exit(1);
  }
}

const frontendUrls = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const env = {
  port: Number(process.env.PORT) || 4000,
  isProd: process.env.NODE_ENV === 'production',
  frontendUrls,
  // Base de los links de opinión. Si falta, se usa la primera URL de FRONTEND_URL (no la lista entera).
  publicSiteUrl: (process.env.PUBLIC_SITE_URL || '').trim() || frontendUrls[0],
  jwtSecret: process.env.JWT_SECRET,
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    folder: process.env.CLOUDINARY_FOLDER || 'schellhas',
  },
};
