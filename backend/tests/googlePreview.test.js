import { describe, expect, it } from 'vitest';
import { app, auth, makeStore, makeUser, request } from './helpers.js';
import Review from '../models/Review.js';
import Product from '../models/Product.js';

describe('google preview sync', () => {
  it('does not publish preview reviews and hides them on disconnect', async () => {
    delete process.env.GOOGLE_PLACES_API_KEY;
    const owner = await makeUser();
    const store = await makeStore(owner);

    const preview = await request(app)
      .post(`/api/store/${store._id}/google-reviews/sync`)
      .set(auth(owner));
    expect(preview.status).toBe(200);
    expect(preview.body.preview).toBe(true);
    expect(await Review.countDocuments({ store: store._id, comment: /\[Preview\]/ })).toBe(0);

    const product = await Product.create({
      store: store._id,
      productHandle: 'google-reviews',
      productTitle: 'Google Reviews',
    });
    await Review.create({
      product: product._id,
      store: store._id,
      customerName: 'Preview Person',
      productTitle: 'Google Reviews',
      rating: 5,
      comment: '[Preview] This must stay private',
      status: 'approved',
      source: 'google',
    });
    await Review.create({
      product: product._id,
      store: store._id,
      customerName: 'Real Person',
      productTitle: 'Google Reviews',
      rating: 5,
      comment: 'A real Google review',
      status: 'approved',
      source: 'google',
    });

    const listed = await request(app)
      .get('/api/public/products/google-reviews/reviews')
      .set('x-api-key', store.apiKey);
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain('[Preview]');
    expect(listed.body.data).toHaveLength(1);

    const disconnected = await request(app)
      .delete(`/api/store/${store._id}/google-reviews`)
      .set(auth(owner));
    expect(disconnected.status).toBe(200);

    const after = await request(app)
      .get('/api/public/products/google-reviews/reviews')
      .set('x-api-key', store.apiKey);
    expect(after.body.data || []).toHaveLength(0);
    const kept = await Review.find({ store: store._id, source: 'google' }).setOptions({ includeDeleted: true });
    expect(kept.length).toBe(2);
    expect(kept.every((row) => row.isDeleted)).toBe(true);
  });
});
