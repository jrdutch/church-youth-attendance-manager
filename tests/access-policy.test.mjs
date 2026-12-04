import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeAccess, safeNextPath } from '../src/lib/access-policy.ts';

// Anonymous access is the thing most likely to regress by accident, so these
// lock down exactly which URLs answer without a session.

test('only the self-protecting API routes are public', () => {
  for (const p of [
    '/api/auth/login',
    '/api/auth/setup',
    '/api/webhook/registration',
    '/api/cron/run',
    '/api/kiosk/pair',               // rate limited; the code is the credential
  ]) assert.equal(routeAccess(p), 'public', `${p} should be public`);
});

test('kiosk routes are reachable by a paired tablet, never anonymously', () => {
  for (const p of [
    '/kiosk',
    '/api/kiosk/roster',
    '/api/kiosk/events',
    '/api/kiosk/leaders',
    '/api/kiosk/verify-pin',
    '/api/attendance',
    '/api/attendance/checkin',
    '/api/attendance/correct',
    '/api/guests/checkin',
    '/api/leaders/checkin',
    '/api/service/lookup',
  ]) assert.equal(routeAccess(p), 'kiosk', `${p} should be kiosk-level`);
});

test('a kiosk tablet cannot reach anything beyond the kiosk', () => {
  for (const p of [
    '/api/students',                 // whole records: medical, custody, family
    '/api/students/12',
    '/api/attendance/checkout',      // authorized pickup adults
    '/api/reports',
    '/api/moments',
    '/api/thresholds',
    '/dashboard',
    '/students',
    '/print',
  ]) assert.notEqual(routeAccess(p), 'kiosk', `${p} must NOT be kiosk-reachable`);
});

test('kiosk access is by exact path, so sub-paths do not inherit it', () => {
  // /api/attendance is kiosk-level; its children must not be
  assert.equal(routeAccess('/api/attendance'), 'kiosk');
  assert.equal(routeAccess('/api/attendance/report'), 'signed-in');
  assert.equal(routeAccess('/api/kiosk/roster/all'), 'signed-in');
});

test('student and family data requires a session', () => {
  for (const p of [
    '/api/students', '/api/students/12', '/api/groups', '/api/events',
    '/api/reports', '/api/moments', '/api/thresholds',
    '/dashboard', '/students', '/families', '/reports', '/print', '/path',
  ]) assert.equal(routeAccess(p), 'signed-in', `${p} must not be public`);
});

test('admin areas require the admin role', () => {
  for (const p of ['/admin', '/admin/users', '/api/admin/flocknote', '/api/admin/summary'])
    assert.equal(routeAccess(p), 'admin', `${p} should be admin-only`);
});

test('the sign-in page, password-setup links and the guide stay public', () => {
  assert.equal(routeAccess('/'), 'public');
  assert.equal(routeAccess('/setup/abc123'), 'public');
  assert.equal(routeAccess('/guide.html'), 'public');
});

test('a public prefix does not open a route that merely starts with it', () => {
  // "/api/cronies" must not inherit "/api/cron"'s public access
  assert.equal(routeAccess('/api/cronies'), 'signed-in');
  assert.equal(routeAccess('/api/auth/loginsomething'), 'signed-in');
  assert.equal(routeAccess('/api/auth/me'), 'signed-in');
});

test('static assets stay public', () => {
  for (const p of ['/logo.png', '/manifest.json', '/sw.js', '/icon-192.png'])
    assert.equal(routeAccess(p), 'public', `${p} should be public`);
});

test('safeNextPath only allows same-site paths', () => {
  assert.equal(safeNextPath('/kiosk'), '/kiosk');
  assert.equal(safeNextPath('/reports?range=30'), '/reports?range=30');
  // Open-redirect attempts
  assert.equal(safeNextPath('//evil.example.com'), null);
  assert.equal(safeNextPath('/\\evil.example.com'), null);
  assert.equal(safeNextPath('https://evil.example.com'), null);
  assert.equal(safeNextPath('javascript:alert(1)'), null);
  assert.equal(safeNextPath('/kiosk\nSet-Cookie: x=1'), null);
  assert.equal(safeNextPath(null), null);
  assert.equal(safeNextPath(''), null);
});
