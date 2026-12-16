import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { LIMITE_FUNCOES, verificarOrcamentoFuncoes } from '../scripts/check-funcoes.js';

function fixture(t, n) {
  const dir = mkdtempSync(join(tmpdir(), 'aa-funcoes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'gallery'));
  for (let i = 0; i < n; i++) writeFileSync(join(dir, 'gallery', 'rota' + i + '.js'), '');
  return dir;
}
test('orçamento permite exatamente 12 funções, inclusive aninhadas', t => {
  const dir = fixture(t, LIMITE_FUNCOES - 1);
  writeFileSync(join(dir, 'session.js'), '');
  const rotas = verificarOrcamentoFuncoes(dir);
  assert.equal(rotas.length, 12);
  assert.ok(rotas.includes('gallery/rota0.js'));
  assert.ok(rotas.includes('session.js'));
});
test('orçamento rejeita a décima terceira função', t => {
  assert.throws(() => verificarOrcamentoFuncoes(fixture(t, 13)), /13\/12/);
});
test('orçamento rejeita runtime não revisado em api', t => {
  const dir = fixture(t, 1);
  writeFileSync(join(dir, 'outra.ts'), '');
  assert.throws(() => verificarOrcamentoFuncoes(dir), /não previsto/);
});
test('orçamento bloqueia árvore vazia', t => {
  assert.throws(() => verificarOrcamentoFuncoes(fixture(t, 0)), /Nenhuma função/);
});
test('orçamento rejeita configuração ou auxiliares em api', t => {
  const dir = fixture(t, 1);
  writeFileSync(join(dir, 'config.json'), '{}');
  assert.throws(() => verificarOrcamentoFuncoes(dir), /não previsto/);
});
