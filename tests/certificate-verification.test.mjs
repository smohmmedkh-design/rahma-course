import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = (await readFile(new URL('../src/verify.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\s*$/gm, '');
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const name = 'اسم تجريبي';
const encoded = Buffer.from(name).toString('base64url');
const signature = sign('sha256', Buffer.from(`rahmah-certificate-v1\n${name}`), {
  key: privateKey,
  dsaEncoding: 'ieee-p1363'
}).toString('base64url');
const validHash = `#v1.${encoded}.${signature}`;

function setup(hash) {
  const nodes = Object.fromEntries([
    'verification-status', 'certificate-details', 'attendee-name',
    'verification-page', 'verify-title', 'verify-intro', 'certificate-download', 'download-error'
  ]
    .map((id) => {
      const classes = new Set();
      return [id, {
        textContent: '', hidden: false, disabled: false,
        addEventListener() {},
        classList: {
          add: (...names) => names.forEach((value) => classes.add(value)),
          remove: (...names) => names.forEach((value) => classes.delete(value)),
          contains: (value) => classes.has(value)
        }
      }];
    }));
  let onHashChange;
  const window = {
    location: { hash },
    addEventListener(event, callback) {
      assert.equal(event, 'hashchange');
      onHashChange = callback;
    }
  };
  vm.runInNewContext(source, {
    window,
    document: { querySelector: (selector) => nodes[selector.slice(1)] },
    publicKey: publicKey.export({ format: 'jwk' }),
    crypto: webcrypto, atob, Uint8Array, TextDecoder, TextEncoder
  });
  return {
    nodes,
    navigate(nextHash) {
      window.location.hash = nextHash;
      onHashChange();
    }
  };
}

async function waitFor(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail('Verification did not finish');
}

test('valid signatures display their signed name', async () => {
  const { nodes } = setup(validHash);
  await waitFor(() => nodes['verification-status'].classList.contains('success-message'));
  assert.equal(nodes['attendee-name'].textContent, name);
  assert.equal(nodes['certificate-details'].hidden, false);
  assert.equal(nodes['certificate-download'].disabled, false);
  assert.equal(nodes['download-error'].hidden, true);
  assert.equal(nodes['verify-title'].textContent, 'يا مرحبًا بك');
  assert.equal(nodes['verify-intro'].hidden, true);
  assert.equal(nodes['verification-page'].classList.contains('is-verified'), true);
});

test('changed or malformed links clear details and are rejected', async () => {
  const page = setup(validHash);
  await waitFor(() => page.nodes['verification-status'].classList.contains('success-message'));
  page.nodes['certificate-download'].disabled = true;
  page.nodes['download-error'].hidden = false;
  const alteredName = Buffer.from('اسم آخر').toString('base64url');
  for (const hash of [`#v1.${alteredName}.${signature}`, '#invalid']) {
    page.navigate(hash);
    assert.equal(page.nodes['certificate-details'].hidden, true);
    assert.equal(page.nodes['attendee-name'].textContent, '');
    assert.equal(page.nodes['certificate-download'].disabled, false);
    assert.equal(page.nodes['download-error'].hidden, true);
    await waitFor(() => page.nodes['verification-status'].classList.contains('notice-error'));
    assert.equal(page.nodes['certificate-details'].hidden, true);
    assert.equal(page.nodes['verification-page'].classList.contains('is-verified'), false);
    assert.equal(page.nodes['verify-intro'].hidden, false);
  }
});

test('an earlier verification cannot overwrite a newer invalid link', async () => {
  const page = setup(validHash);
  page.navigate('#invalid');
  await waitFor(() => page.nodes['verification-status'].classList.contains('notice-error'));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(page.nodes['certificate-details'].hidden, true);
  assert.equal(page.nodes['attendee-name'].textContent, '');
});
