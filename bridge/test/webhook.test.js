import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

function verifyWebhook(body, secret, signature) {
  if (!secret || !signature?.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

test('webhook HMAC accepts valid payload and rejects tampering', () => {
  const secret = 'high-entropy-test-secret';
  const body = Buffer.from(JSON.stringify({ action: 'opened' }));
  const signature = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
  assert.equal(verifyWebhook(body, secret, signature), true);
  assert.equal(verifyWebhook(Buffer.from('tampered'), secret, signature), false);
  assert.equal(verifyWebhook(body, secret, 'sha1=bad'), false);
});
