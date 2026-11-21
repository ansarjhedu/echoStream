import { beforeEach, describe, expect, it } from 'vitest';
import sendEmail from '../utils/sendEmail.js';
import { app, makeStore, makeUser, request } from './helpers.js';

describe('public review requests', () => {
  beforeEach(() => {
    sendEmail.mockClear();
  });

  it('rejects a publishable key and escapes HTML in the email', async () => {
    const owner = await makeUser();
    const store = await makeStore(owner);
    const body = {
      customerEmail: 'buyer@example.com',
      customerName: '<a href="https://evil.test">click</a>',
      productHandle: 'blue-tee',
      productTitle: '<img src=x onerror=alert(1)>',
    };

    const open = await request(app)
      .post('/api/public/review-requests')
      .set('x-api-key', store.apiKey)
      .send(body);
    expect(open.status).toBe(401);
    expect(sendEmail).not.toHaveBeenCalled();

    const sent = await request(app)
      .post('/api/public/review-requests')
      .set('x-api-key', store.apiKey)
      .set('x-store-secret', store.verificationSecret)
      .send(body);
    expect(sent.status).toBe(200);
    const html = sendEmail.mock.calls[0][0].html;
    expect(html).not.toContain('<a href="https://evil.test">');
    expect(html).toContain('&lt;a href=');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');

    const again = await request(app)
      .post('/api/public/review-requests')
      .set('x-api-key', store.apiKey)
      .set('x-store-secret', store.verificationSecret)
      .send(body);
    expect(again.status).toBe(429);
  });
});
