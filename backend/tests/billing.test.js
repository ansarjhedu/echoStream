import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { app, auth, makeUser, request } from './helpers.js';
import User from '../models/User.js';
import { deriveBillingView } from '../utils/plans.js';

function sign(body) {
  return crypto.createHmac('sha256', process.env.LEMONSQUEEZY_WEBHOOK_SECRET).update(body).digest('hex');
}

describe('Lemon Squeezy billing', () => {
  it('derives an active status when a paid plan still has a card and a future renewal', () => {
    const view = deriveBillingView({
      plan: 'growth',
      subscriptionStatus: 'none',
      currentPeriodEnd: new Date('2027-01-01T00:00:00.000Z'),
      paymentMethodLast4: '4242',
    });
    expect(view.planId).toBe('growth');
    expect(view.subscriptionStatus).toBe('active');
  });

  it('accepts a valid webhook signature and rejects a tampered body', async () => {
    const owner = await makeUser();
    const event = {
      meta: {
        event_name: 'subscription_updated',
        custom_data: { echo_user_id: String(owner._id), plan_id: 'growth' },
      },
      data: {
        id: 'sub_test_1',
        attributes: {
          status: 'active',
          renews_at: '2027-06-01T00:00:00.000Z',
          card_brand: 'visa',
          card_last_four: '4242',
        },
      },
    };
    const raw = JSON.stringify(event);
    const missing = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .send(raw);
    expect(missing.status).toBe(401);

    const bad = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('x-signature', sign(`${raw} `))
      .send(raw);
    expect(bad.status).toBe(401);

    const ok = await request(app)
      .post('/api/billing/webhook')
      .set('Content-Type', 'application/json')
      .set('x-signature', sign(raw))
      .send(raw);
    expect(ok.status).toBe(200);
    const saved = await User.findById(owner._id);
    expect(saved.plan).toBe('growth');
    expect(saved.subscriptionStatus).toBe('active');
    expect(saved.paymentMethodLast4).toBe('4242');

    const listed = await request(app).get('/api/admin/subscriptions/list').set(auth(await makeUser({ role: 'admin', userName: 'Billing Admin' })));
    const row = listed.body.data.find((o) => String(o._id) === String(owner._id));
    expect(row.displayedPlan).toBe('growth');
    expect(row.displayedStatus).toBe('active');
  });

  it('lists a paid owner under Active when the stored status is still none', async () => {
    const owner = await makeUser({
      plan: 'growth',
      subscriptionStatus: 'none',
      currentPeriodEnd: new Date('2027-01-01T00:00:00.000Z'),
      paymentMethodLast4: '4242',
      userName: 'Stacy',
    });
    const admin = await makeUser({ role: 'admin', userName: 'Billing Admin' });
    const listed = await request(app)
      .get('/api/admin/subscriptions/list?status=active')
      .set(auth(admin));
    expect(listed.status).toBe(200);
    const row = listed.body.data.find((o) => String(o._id) === String(owner._id));
    expect(row.displayedStatus).toBe('active');
    expect(row.displayedPlan).toBe('growth');
    expect(row.planLabel).toBe('Growth');
    expect(row.renewingMonthly).toBe(true);
  });
});
