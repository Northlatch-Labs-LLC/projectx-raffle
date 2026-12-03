// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientKey, rateLimit } from './rpc-rate-limit';

const REQ = (xff?: string) =>
  new Request('https://protocolx.io/api/rpc', {
    method: 'POST',
    headers: xff ? { 'x-forwarded-for': xff } : {},
  });

test('rate limit: first request passes and starts a fresh window', () => {
  const verdict = rateLimit('1.2.3.4', 1_000_000);
  assert.equal(verdict.allowed, true);
  assert.equal(verdict.retryAfterSeconds, 0);
});

test('rate limit: requests inside the window accumulate until over the limit', () => {
  const start = 2_000_000;
  let last = { allowed: true, retryAfterSeconds: 0 };
  for (let i = 0; i < 60; i++) last = rateLimit('5.6.7.8', start);
  assert.equal(last.allowed, true, 'request 60 is the last one inside the limit');
  last = rateLimit('5.6.7.8', start + 1);
  assert.equal(last.allowed, false, 'request 61 breaches');
  assert.equal(last.retryAfterSeconds > 0, true);
});

test('rate limit: window reset restores the budget', () => {
  const start = 3_000_000;
  for (let i = 0; i < 65; i++) rateLimit('9.10.11.12', start);
  const later = rateLimit('9.10.11.12', start + 60_001);
  assert.equal(later.allowed, true);
});

test('rate limit: distinct clients do not share a bucket', () => {
  const start = 4_000_000;
  for (let i = 0; i < 60; i++) rateLimit('20.0.0.1', start);
  assert.equal(rateLimit('20.0.0.1', start + 1).allowed, false);
  assert.equal(rateLimit('20.0.0.2', start + 1).allowed, true);
});

test('client key: x-forwarded-for first hop wins, then x-real-ip, then unknown', () => {
  assert.equal(clientKey(REQ('31.0.0.1, 10.0.0.1')), '31.0.0.1');
  const realOnly = new Request('https://protocolx.io/api/rpc', { method: 'POST', headers: { 'x-real-ip': '32.0.0.1' } });
  assert.equal(clientKey(realOnly), '32.0.0.1');
  assert.equal(clientKey(REQ()), 'unknown');
});
