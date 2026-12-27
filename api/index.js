// Entrada para Vercel: la app de Express corre como función serverless (sin app.listen).
// En local se sigue usando src/server.js (npm run dev / dev:prod).
import { app } from '../src/app.js';

export default app;
