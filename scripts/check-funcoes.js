import { readdirSync, lstatSync } from 'node:fs';
import { join, relative } from 'node:path';

export const LIMITE_FUNCOES = 12;

// Convenção deste projeto sem framework: cada .js em api/ é uma função.
// Suporte a outros runtimes, links ou arquivos auxiliares exige revisão explícita.
export function verificarOrcamentoFuncoes(raizApi) {
  if (!lstatSync(raizApi).isDirectory()) throw new Error('api deve ser um diretório real');
  const rotas = [];
  function visitar(dir) {
    for (const entrada of readdirSync(dir, { withFileTypes: true })) {
      const caminho = join(dir, entrada.name);
      const nome = relative(raizApi, caminho).split('\\').join('/');
      if (entrada.isDirectory() && !entrada.name.startsWith('.')) visitar(caminho);
      else if (entrada.isFile() && !entrada.name.startsWith('.') && entrada.name.endsWith('.js')) rotas.push(nome);
      else throw new Error('Arquivo ou diretório não previsto em api/: ' + nome + '. Mantenha auxiliares em lib/ e revise novas convenções.');
    }
  }
  visitar(raizApi);
  rotas.sort();
  if (rotas.length === 0) throw new Error('Nenhuma função encontrada em api/');
  if (rotas.length > LIMITE_FUNCOES) {
    throw new Error('Limite do projeto Hobby excedido: ' + rotas.length + '/' + LIMITE_FUNCOES + '. Consolide rotas antes da implantação.');
  }
  return rotas;
}
