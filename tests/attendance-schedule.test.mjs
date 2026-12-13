import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = (await readFile(new URL('../src/attendance.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\s*$/gm, '');

function setup(serverTime, attended = {}) {
  const timers = [];
  let elapsed = 0;
  const element = () => ({
    textContent: '',
    hidden: false,
    disabled: false,
    dataset: {},
    classList: { toggle() {}, add() {} },
    addEventListener() {}
  });
  const nodes = Object.fromEntries([
    'loading-message', 'error-message', 'attendee-panel', 'success-message',
    'attendee-name', 'theory-status', 'practical-status'
  ].map((id) => [id, element()]));
  const theory = element();
  const practical = element();
  theory.dataset.session = 'theory';
  practical.dataset.session = 'practical';
  const document = {
    querySelector(selector) {
      if (selector.startsWith('#')) return nodes[selector.slice(1)];
      return selector.includes('theory') ? theory : practical;
    },
    querySelectorAll: () => [theory, practical]
  };
  vm.runInNewContext(source, {
    document,
    window: { location: { href: 'https://example.test/?id=test' } },
    URL,
    performance: { now: () => elapsed },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    getAttendee: async () => ({
      name: 'Test',
      serverTime,
      theoryAttended: false,
      practicalAttended: false,
      ...attended
    }),
    checkIn: async () => ({})
  });
  return {
    nodes, theory, practical, timers,
    advance(milliseconds) { elapsed += milliseconds; }
  };
}

test('both sessions remain locked before their opening times', async () => {
  const page = setup(Date.parse('2026-12-14T15:59:59+03:00'));
  await new Promise(setImmediate);
  assert.equal(page.theory.disabled, true);
  assert.equal(page.practical.disabled, true);
  assert.match(page.nodes['theory-status'].textContent, /الإثنين/);
  assert.match(page.nodes['practical-status'].textContent, /الثلاثاء/);
  assert.doesNotMatch(page.nodes['theory-status'].textContent, /بتوقيت السعودية/);
  assert.doesNotMatch(page.nodes['practical-status'].textContent, /بتوقيت السعودية/);
  assert.equal(page.timers[0].delay, 1000);
  page.advance(1000);
  page.timers[0].callback();
  assert.equal(page.theory.disabled, false);
  assert.equal(page.practical.disabled, true);
});

test('the practical session opens at its own deadline', async () => {
  const page = setup(Date.parse('2026-12-15T15:59:59+03:00'));
  await new Promise(setImmediate);
  assert.equal(page.theory.disabled, false);
  assert.equal(page.practical.disabled, true);
  page.advance(1000);
  page.timers[0].callback();
  assert.equal(page.practical.disabled, false);
});

test('already recorded attendance stays locked after opening', async () => {
  const page = setup(Date.parse('2026-12-15T16:00:00+03:00'), { theoryAttended: true });
  await new Promise(setImmediate);
  assert.equal(page.theory.disabled, true);
  assert.equal(page.nodes['theory-status'].textContent, 'تم تسجيل حضورك ✅');
  assert.equal(page.practical.disabled, false);
});
