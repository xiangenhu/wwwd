import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageKey, helpFor } from '../frontend/help.js';

test('help context is declarative and does not capture URL query data or private input', () => {
  assert.equal(pageKey('#cases?token=private'), 'cases');
  assert.equal(pageKey('#unknown?private=record'), 'home');
  const guide = helpFor({
    pageId: 'cases',
    role: 'anonymous',
    language: 'zh-Hans',
    revision: '1',
    private: 'student record',
  });
  assert.ok(guide.steps.length > 0);
  assert.ok(!JSON.stringify(guide).includes('student record'));
  assert.match(guide.body, /不代表/);
});

test('context changes select the corresponding app guidance, with static fallback', () => {
  assert.notEqual(helpFor({ pageId: 'corpus' }).body, helpFor({ pageId: 'deliberate' }).body);
  assert.equal(helpFor({ pageId: 'missing' }).title, helpFor({ pageId: 'home' }).title);
  assert.equal(helpFor({ pageId: '__proto__' }).title, helpFor({ pageId: 'home' }).title);
  assert.equal(helpFor({ pageId: 'home' }, () => 'translated').title, 'translated');
});
