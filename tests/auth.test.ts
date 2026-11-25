// Unit tests for the forgot-password helpers. Run: npm test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { checkNewPassword, friendlyReset, isValidEmail, rateLimitWait } from '../src/lib/auth.ts';

describe('forgot password', () => {
  test('email check catches typos only', () => {
    assert.ok(isValidEmail('a@b.co'));
    assert.ok(isValidEmail('  first.last+tag@mail.example.com '));
    for (const bad of ['', 'a', 'a@', 'a@b', 'a@b.', 'a b@c.com', '@b.com', 'a@b.c']) assert.ok(!isValidEmail(bad), bad);
  });
  test('new password needs 8+ characters and a matching confirmation', () => {
    assert.match(checkNewPassword('short', 'short')!, /at least 8/);
    assert.match(checkNewPassword('        ', '        ')!, /spaces/);
    assert.match(checkNewPassword('longenough', 'longenougH')!, /match/);
    assert.equal(checkNewPassword('longenough', 'longenough'), null);
  });
  test('rate limits are recognised with or without a wait time', () => {
    assert.equal(rateLimitWait('For security purposes, you can only request this after 42 seconds.'), 42);
    assert.equal(rateLimitWait('email rate limit exceeded'), 0);
    assert.equal(rateLimitWait('Invalid email'), null);
  });
  test('reset errors read as plain language', () => {
    assert.match(friendlyReset('Email link is invalid or has expired'), /expired/);
    assert.match(friendlyReset('invalid request: both auth code and code verifier should be non-empty'), /same device/);
    assert.match(friendlyReset('New password should be different from the old password.'), /haven’t used/);
    assert.match(friendlyReset('Auth session missing!'), /run out/);
  });
});
