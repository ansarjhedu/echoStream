/**
 * Lists stores whose owner id does not point at a live user.
 *
 *   node backend/scripts/reportOrphanedStores.js
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import Store from '../models/Store.js';
import User from '../models/User.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dir, '../.env') });
if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is missing. Set it in backend/.env.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URI);

const stores = await Store.find({}).select('storeName owner status isDeleted').lean();
const orphans = [];
for (const store of stores) {
  const owner = store.owner ? await User.findById(store.owner).select('isDeleted userName') : null;
  if (!owner || owner.isDeleted) {
    orphans.push(store);
    console.log(`- ${store.storeName} (${store._id}) owner=${store.owner || 'missing'} status=${store.status}`);
  }
}
console.log(`Orphaned stores: ${orphans.length}`);
await mongoose.disconnect();
