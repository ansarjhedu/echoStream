import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeEach, vi } from 'vitest';

const downloadDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.mongo-binaries');
fs.mkdirSync(downloadDir, { recursive: true });
process.env.MONGOMS_DOWNLOAD_DIR = downloadDir;
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.CRON_SECRET = 'test-cron-secret';
process.env.LEMONSQUEEZY_WEBHOOK_SECRET = 'test-lemon-secret';
process.env.FRONTEND_URL = 'http://localhost:5173';
delete process.env.GOOGLE_PLACES_API_KEY;

vi.mock('../utils/sendEmail.js', () => ({
  default: vi.fn(async () => ({ messageId: 'test' })),
  isEmailTransportError: () => false,
}));

const mongo = await MongoMemoryServer.create();
process.env.MONGO_URI = mongo.getUri();
await mongoose.connect(mongo.getUri());

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const name of Object.keys(collections)) {
    await collections[name].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
