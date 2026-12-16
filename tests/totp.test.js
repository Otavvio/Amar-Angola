import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Secret, TOTP } from 'otpauth';
import { validarPassoTotp } from '../lib/mfa-totp.js';

// RFC 6238, apêndice B: segredo ASCII 12345678901234567890,
// convertido para Base32; os seis últimos dígitos dos vetores SHA1.
const segredo = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const vetores = [
  [59, '287082'], [1111111109, '081804'], [1111111111, '050471'],
  [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']
];
for (const [segundos, codigo] of vetores) {
  test('TOTP RFC 6238 SHA1 — ' + segundos, () => {
    assert.equal(validarPassoTotp(segredo, codigo, segundos * 1000), Math.floor(segundos / 30));
  });
}

test('TOTP aceita apenas passos atual, anterior e seguinte', () => {
  const t = new TOTP({ secret: segredo, algorithm: 'SHA1', digits: 6, period: 30 });
  const agora = 1234567890000;
  const passo = Math.floor(agora / 30000);
  for (const delta of [-2, -1, 0, 1, 2]) {
    const token = t.generate({ timestamp: agora + delta * 30000 });
    assert.equal(validarPassoTotp(segredo, token, agora), Math.abs(delta) <= 1 ? passo + delta : null);
  }
});

test('TOTP valida fronteira de passo e não confunde zero com rejeição', () => {
  const t = new TOTP({ secret: segredo, algorithm: 'SHA1', digits: 6, period: 30 });
  const token = t.generate({ timestamp: 0 });
  assert.equal(validarPassoTotp(segredo, token, 0), 0);
  assert.equal(validarPassoTotp(segredo, token, 29999), 0);
  assert.equal(validarPassoTotp(segredo, token, 30000), 0);
  assert.equal(validarPassoTotp(segredo, token, 60000), null);
});

test('TOTP rejeita código incorreto e código de outro segredo', () => {
  assert.equal(validarPassoTotp(segredo, '000000', 59000), null);
  const outro = Secret.fromUTF8('abcdefghijklmnopqrst').base32;
  assert.equal(validarPassoTotp(outro, '287082', 59000), null);
});

test('TOTP rejeita formatos de código inválidos sem coerção', () => {
  for (const code of [287082, null, undefined, '', '28708', '2870820', ' 287082', '287082\n', '２８７０８２', {}]) {
    assert.equal(validarPassoTotp(segredo, code, 59000), null);
  }
});

test('TOTP rejeita segredos curtos, não canônicos e malformados', () => {
  for (const s of [null, {}, '', 'A'.repeat(25), 'A'.repeat(25) + 'B', 'A'.repeat(27), 'A'.repeat(129), segredo.toLowerCase(), segredo+'=', segredo+'!', segredo+'\n']) {
    assert.equal(validarPassoTotp(s, '287082', 59000), null);
  }
});

test('TOTP rejeita relógio inválido', () => {
  for (const ts of [-1, NaN, Infinity, 1.5, null, '59000', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validarPassoTotp(segredo, '287082', ts), null);
  }
});

test('TOTP valida o segredo sintético decifrado somente para sua conta', async () => {
  const { criptografarSegredo, descriptografarSegredo } = await import('../lib/mfa-crypto.js');
  const anterior = process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32);
  try {
    const conta = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const outra = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const cifrado = criptografarSegredo(segredo, conta);
    assert.equal(validarPassoTotp(descriptografarSegredo(cifrado, conta), '287082', 59000), 1);
    assert.throws(() => descriptografarSegredo(cifrado, outra));
    assert.equal(validarPassoTotp(cifrado, '287082', 59000), null);
  } finally {
    if (anterior === undefined) delete process.env.MFA_ENCRYPTION_KEY;
    else process.env.MFA_ENCRYPTION_KEY = anterior;
  }
});
