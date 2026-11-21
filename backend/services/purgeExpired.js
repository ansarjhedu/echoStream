import Review from '../models/Review.js';
import Product from '../models/Product.js';
import Store from '../models/Store.js';
import User from '../models/User.js';
import Support from '../models/Support.js';
import { deleteCloudinaryImages } from '../utils/cloudinary.js';

const collectReviewImageUrls = (reviews = []) => {
  const urls = [];
  for (const review of reviews) {
    if (Array.isArray(review.images)) urls.push(...review.images);
  }
  return urls;
};

const collectSupportImageUrls = (tickets = []) => {
  const urls = [];
  for (const ticket of tickets) {
    for (const msg of ticket.conversation || []) {
      if (Array.isArray(msg.images)) urls.push(...msg.images);
    }
  }
  return urls;
};

async function eraseStores(storeIds) {
  if (!storeIds.length) return 0;
  const storeReviews = await Review.find({ store: { $in: storeIds } })
    .setOptions({ includeDeleted: true })
    .select('images');
  await deleteCloudinaryImages(collectReviewImageUrls(storeReviews));
  await Review.deleteMany({ store: { $in: storeIds } });
  await Product.deleteMany({ store: { $in: storeIds } });
  await Store.deleteMany({ _id: { $in: storeIds } });
  return storeIds.length;
}

/** Live stores whose owner document is gone are moved to the 30-day trash. */
async function retireOrphanedStores() {
  const stores = await Store.find({ isDeleted: { $ne: true } }).select('_id owner');
  if (!stores.length) return 0;
  const ownerIds = [...new Set(stores.map((store) => String(store.owner)).filter(Boolean))];
  const users = await User.find({ _id: { $in: ownerIds }, isDeleted: { $ne: true } }).select('_id');
  const live = new Set(users.map((user) => String(user._id)));
  const orphanIds = stores.filter((store) => !live.has(String(store.owner))).map((store) => store._id);
  if (!orphanIds.length) return 0;
  const now = new Date();
  await Store.updateMany(
    { _id: { $in: orphanIds } },
    { $set: { isDeleted: true, deletedAt: now, status: 'deleted', isActive: false } }
  );
  await Product.updateMany({ store: { $in: orphanIds } }, { $set: { isDeleted: true, deletedAt: now } });
  await Review.updateMany({ store: { $in: orphanIds } }, { $set: { isDeleted: true, deletedAt: now } });
  return orphanIds.length;
}

/** Permanently remove stores and users that have been soft-deleted for 30 days. Idempotent. */
export async function purgeExpiredData() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const summary = { stores: 0, users: 0, ghosts: 0, orphans: 0 };

  const expiredStores = await Store.find({
    isDeleted: true,
    deletedAt: { $lte: thirtyDaysAgo },
  }).select('_id');

  if (expiredStores.length > 0) {
    summary.stores = await eraseStores(expiredStores.map((store) => store._id));
  }

  const expiredUsers = await User.find({
    isDeleted: true,
    deletedAt: { $lte: thirtyDaysAgo },
  }).select('_id profilePic');

  if (expiredUsers.length > 0) {
    const userIds = expiredUsers.map((user) => user._id);
    await deleteCloudinaryImages(expiredUsers.map((u) => u.profilePic).filter(Boolean));
    const tickets = await Support.find({ owner: { $in: userIds } }).select('conversation.images');
    await deleteCloudinaryImages(collectSupportImageUrls(tickets));
    await Support.deleteMany({ owner: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
    summary.users = userIds.length;
  }

  const ghosts = await User.find({
    isVerified: false,
    otpExpire: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  }).select('_id');
  if (ghosts.length > 0) {
    const ghostIds = ghosts.map((user) => user._id);
    const ghostStores = await Store.find({ owner: { $in: ghostIds } }).select('_id');
    await eraseStores(ghostStores.map((store) => store._id));
    const abandonedUsers = await User.deleteMany({ _id: { $in: ghostIds } });
    summary.ghosts = abandonedUsers.deletedCount || 0;
  }

  summary.orphans = await retireOrphanedStores();
  return summary;
}
