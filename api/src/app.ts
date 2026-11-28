import path from 'path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import accountsRoutes from './routes/accounts.routes';
import authRoutes from './routes/auth.routes';
import devicesRoutes from './routes/devices.routes';
import dishesRoutes from './routes/dishes.routes';
import menusRoutes from './routes/menus.routes';
import ordersRoutes from './routes/orders.routes';
import scholarshipsRoutes from './routes/scholarships.routes';
import slotsRoutes from './routes/slots.routes';
import statsRoutes from './routes/stats.routes';
import subscriptionsRoutes from './routes/subscriptions.routes';
import usersRoutes from './routes/users.routes';

export function createApp() {
  const app = express();
  const env = getEnv();

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '1mb' }));

  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', serverTime: new Date().toISOString() });
  });

  app.use('/auth', authRoutes);
  app.use('/dishes', dishesRoutes);
  app.use('/menus', menusRoutes);
  app.use('/slots', slotsRoutes);
  app.use('/orders', ordersRoutes);
  app.use('/scholarships', scholarshipsRoutes);
  app.use('/accounts', accountsRoutes);
  app.use('/users', usersRoutes);
  app.use('/subscriptions', subscriptionsRoutes);
  app.use('/stats', statsRoutes);
  app.use('/devices', devicesRoutes);

  app.use(errorHandler);
  return app;
}
