import mongoose from 'mongoose';
import { createApp } from './app';
import { getEnv } from './config/env';
import { ensureDefaults } from './services/defaults';

async function main() {
  const env = getEnv();
  await mongoose.connect(env.MONGODB_URI);
  await ensureDefaults();

  const app = createApp();
  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`CampusEats API listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
