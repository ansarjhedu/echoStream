import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../index.js';
import User from '../models/User.js';
import Store from '../models/Store.js';
import Product from '../models/Product.js';
import Review from '../models/Review.js';

let seq = 0;

export function nextEmail(prefix = 'user') {
  seq += 1;
  return `${prefix}${seq}@example.com`;
}

export async function makeUser(overrides = {}) {
  return User.create({
    userName: 'Test Owner',
    email: nextEmail('owner'),
    password: 'blueboat7',
    isVerified: true,
    role: 'owner',
    plan: 'free',
    subscriptionStatus: 'none',
    ...overrides,
  });
}

export function tokenFor(user) {
  return jwt.sign(
    { userId: user._id, tokenVersion: user.tokenVersion || 0 },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
}

export function auth(user) {
  return { Authorization: `Bearer ${tokenFor(user)}` };
}

export async function makeStore(owner, overrides = {}) {
  const store = await Store.create({
    storeName: `Store ${nextEmail('store').split('@')[0]}`,
    storeType: 'ecommerce',
    owner: owner._id,
    status: 'live',
    isActive: true,
    ...overrides,
  });
  return Store.findById(store._id).select('+verificationSecret +apiKey');
}

export async function makeReview(store, overrides = {}) {
  const product = await Product.create({
    store: store._id,
    productHandle: overrides.productHandle || 'blue-tee',
    productTitle: overrides.productTitle || 'Blue Tee',
  });
  return Review.create({
    product: product._id,
    store: store._id,
    customerName: 'Avery Stone',
    customerEmail: nextEmail('buyer'),
    productTitle: product.productTitle,
    rating: 5,
    comment: 'Loved it',
    status: 'approved',
    ...overrides,
    product: overrides.product || product._id,
  });
}

export function cookieHeader(res) {
  const raw = res.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.map((entry) => entry.split(';')[0]).join('; ');
}

export { app, request };
