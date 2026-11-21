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

/** Permanently remove stores and users that have been soft-deleted for 30 days. Idempotent. */
export async function purgeExpiredData() {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const summary = { stores: 0, users: 0, ghosts: 0 };

  const expiredStores = await Store.find({
    isDeleted: true,
    deletedAt: { $lte: thirtyDaysAgo },
  }).select('_id');

  if (expiredStores.length > 0) {
    const storeIds = expiredStores.map((store) => store._id);
    const storeReviews = await Review.find({ store: { $in: storeIds } }).select('images');
    await deleteCloudinaryImages(collectReviewImageUrls(storeReviews));
    await Review.deleteMany({ store: { $in: storeIds } });
    await Product.deleteMany({ store: { $in: storeIds } });
    await Store.deleteMany({ _id: { $in: storeIds } });
    summary.stores = storeIds.length;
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

  const abandonedUsers = await User.deleteMany({
    isVerified: false,
    otpExpire: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  });
  summary.ghosts = abandonedUsers.deletedCount || 0;
  return summary;
}
