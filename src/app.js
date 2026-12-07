import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requireAuth } from './middlewares/auth.js';
import { errorHandler } from './middlewares/error.js';
import authRoutes from './modules/auth/auth.routes.js';
import branchesRoutes from './modules/branches/branches.routes.js';
import categoriesRoutes from './modules/categories/categories.routes.js';
import productsRoutes from './modules/products/products.routes.js';
import promotionsRoutes from './modules/promotions/promotions.routes.js';
import bannersRoutes from './modules/banners/banners.routes.js';
import servicesRoutes from './modules/services/services.routes.js';
import pricesRoutes from './modules/prices/prices.routes.js';
import statsRoutes from './modules/stats/stats.routes.js';
import { adminReviewsRouter } from './modules/reviews/reviews.routes.js';
import publicRoutes from './modules/public/public.routes.js';

export const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.frontendUrls, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
if (!env.isProd) app.use(morgan('dev'));

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Catálogo público
app.use('/api/public', publicRoutes);

// Panel interno
app.use('/api/auth', authRoutes);
const admin = express.Router();
admin.use(requireAuth);
admin.use('/branches', branchesRoutes);
admin.use('/categories', categoriesRoutes);
admin.use('/products', productsRoutes);
admin.use('/promotions', promotionsRoutes);
admin.use('/banners', bannersRoutes);
admin.use('/services', servicesRoutes);
admin.use('/prices', pricesRoutes);
admin.use('/reviews', adminReviewsRouter);
admin.use('/stats', statsRoutes);
app.use('/api/admin', admin);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(errorHandler);
