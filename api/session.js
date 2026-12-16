import { verificarSessao } from '../lib/auth.js';
import { protegerMutacao } from '../lib/security.js';
import { validarEntradaMfa } from '../lib/mfa-validacao.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  // A rota MFA é reescrita para esta função para respeitar o limite Hobby.
  // O seletor não concede privilégios: este fluxo nunca emite sessão.
  if (req.query?.acao === 'mfa-validar') {
    if (req.method !== 'POST') return res.status(405).json({erro:'Método não permitido'});
    if (!protegerMutacao(req,res)) return;
    if (!validarEntradaMfa(req.body)) return res.status(400).json({erro:'Formato inválido'});
    return res.status(503).json({erro:'Verificação temporariamente indisponível'});
  }
  if (req.method !== 'GET') return res.status(405).json({erro:'Método não permitido'});
  const sessao = await verificarSessao(req);
  return res.status(200).json({ logado: !!sessao });
}
