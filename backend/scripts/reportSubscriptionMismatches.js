/**
 * Lists owners whose stored plan and subscriptionStatus disagree.
 *
 *   node backend/scripts/reportSubscriptionMismatches.js
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import User from '../models/User.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dir, '../.env') });
if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is missing. Set it in backend/.env.');
  process.exit(1);
}
await mongoose.connect(process.env.MONGO_URI);

const live = ['active', 'past_due', 'trialing'];
const owners = await User.find({ role: 'owner', isDeleted: { $ne: true } })
  .select('userName email plan subscriptionStatus currentPeriodEnd paymentMethodLast4 lemonSqueezySubscriptionId')
  .lean();

const mismatches = owners.filter((owner) => {
  const plan = owner.plan || 'free';
  const status = owner.subscriptionStatus || 'none';
  const paid = plan !== 'free';
  const statusLive = live.includes(status);
  return (paid && !statusLive) || (!paid && statusLive);
});

console.log(`Owners checked: ${owners.length}`);
console.log(`Mismatches: ${mismatches.length}`);
for (const owner of mismatches) {
  console.log(
    `- ${owner.email} plan=${owner.plan} status=${owner.subscriptionStatus || 'none'} renews=${owner.currentPeriodEnd || 'none'} card=${owner.paymentMethodLast4 || 'none'}`
  );
}

await mongoose.disconnect();
