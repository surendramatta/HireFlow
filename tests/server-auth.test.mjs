import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFirebaseClaims, createRateLimiter } from '../server/auth.ts';

const PROJECT = 'demo-hireflow';
const NOW = 1_800_000_000;

function claims(overrides = {}) {
  return {
    iss: `https://securetoken.google.com/${PROJECT}`,
    aud: PROJECT,
    sub: 'user-123',
    auth_time: NOW - 10,
    exp: NOW + 3600,
    email: 'candidate@example.com',
    firebase: { sign_in_provider: 'password' },
    ...overrides,
  };
}

test('accepts a well-formed Firebase ID token for the configured project', () => {
  const user = validateFirebaseClaims(claims(), PROJECT, NOW);
  assert.deepEqual(user, { uid: 'user-123', email: 'candidate@example.com', anonymous: false });
});

test('rejects tokens issued for a different Firebase project', () => {
  assert.throws(() => validateFirebaseClaims(claims({ iss: 'https://securetoken.google.com/other' }), PROJECT, NOW), /issuer/);
  assert.throws(() => validateFirebaseClaims(claims({ aud: 'other' }), PROJECT, NOW), /audience/);
});

test('rejects expired tokens and tokens with a future auth_time', () => {
  assert.throws(() => validateFirebaseClaims(claims({ exp: NOW - 1 }), PROJECT, NOW), /expired/);
  assert.throws(() => validateFirebaseClaims(claims({ auth_time: NOW + 10_000 }), PROJECT, NOW), /auth_time/);
});

test('rejects tokens without a usable subject and fails closed without a project id', () => {
  assert.throws(() => validateFirebaseClaims(claims({ sub: '' }), PROJECT, NOW), /subject/);
  assert.throws(() => validateFirebaseClaims(claims({ sub: undefined }), PROJECT, NOW), /subject/);
  assert.throws(() => validateFirebaseClaims(claims(), '', NOW), /projectId/);
});

test('marks anonymous sign-ins so they can be distinguished from accounts', () => {
  const user = validateFirebaseClaims(claims({ firebase: { sign_in_provider: 'anonymous' }, email: undefined }), PROJECT, NOW);
  assert.equal(user.anonymous, true);
  assert.equal(user.email, undefined);
});

test('rate limiter allows the quota per window then blocks until the window resets', () => {
  let t = 0;
  const limiter = createRateLimiter(2, 60_000, () => t);
  assert.equal(limiter.check('u1').allowed, true);
  assert.equal(limiter.check('u1').allowed, true);
  const blocked = limiter.check('u1');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 60);
  assert.equal(limiter.check('u2').allowed, true, 'limits are per user');
  t = 60_001;
  assert.equal(limiter.check('u1').allowed, true, 'window resets');
});
