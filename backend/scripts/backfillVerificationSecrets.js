/**
 * Idempotent. Sets verificationSecret on stores that do not have one.
 * Does not change apiKey.
 *
 *   node backend/scripts/backfillVerificationSecrets.js
 *
 * Requires MONGO_URI in backend/.env. Do not run this against production
 * until you have reviewed the dry output. Pass --apply to write.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import Store from '../models/Store.js';
import { generateVerificationSecret } from '../utils/storeSecret.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dir, '../.env') });
if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is missing. Set it in backend/.env.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URI);

const apply = process.argv.includes('--apply');

const missing = await Store.find({
  $or: [
    { verificationSecret: { $exists: false } },
    { verificationSecret: null },
    { verificationSecret: '' },
  ],
}).select('+verificationSecret _id storeName');

console.log(`Stores missing a verification secret: ${missing.length}`);
for (const store of missing) {
  console.log(`- ${store.storeName} (${store._id})`);
  if (apply) {
    store.verificationSecret = generateVerificationSecret();
    await store.save();
  }
}
if (!apply) console.log('Dry run. Re-run with --apply to write secrets.');
else console.log('Secrets written. Publishable API keys were not changed.');

await mongoose.disconnect();
