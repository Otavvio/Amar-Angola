// Protótipo de resposta HTTP: NÃO importar nas rotas antes da homologação
// do SQL, recuperação/cadastro MFA e isolamento das versões antigas.
import { isIP } from 'node:net';
import { verificarMfaIsolado } from './mfa-fluxo-isolado.js';
import { recuperarMfaIsolado } from './mfa-recuperacao-isolada.js';
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const mensagens = {
  400:'Formato inválido',401:'Verificação inválida ou expirada',403:'Origem não autorizada',
  405:'Método não permitido',429:'Muitas tentativas',503:'Verificação temporariamente indisponível'
};
const resposta = status => ({status, headers:{'Cache-Control':'no-store'},body:{erro:mensagens[status]}});
const confirmar = r => {
  if (!r || r.error !== null || !Object.hasOwn(r, 'data')) throw Error('Banco indisponível');
  return r.data;
};
function origemValida(origem) {
  try { const u = new URL(origem); return u.protocol === 'https:' && u.origin === origem; }
  catch { return false; }
}
async function compensar(banco, sessao, notificar) {
  try {
    confirmar(await banco.from('admin_sessions').update({revoked_at:new Date().toISOString()})
      .eq('id',sessao.sid).eq('admin_id',sessao.adminId).is('revoked_at',null));
  } catch {
    // Evento fixo, nunca incluir exceção, token, IP ou identificadores.
    try { notificar('mfa_revogacao_compensatoria_indisponivel'); } catch {}
  }
}

// Todos os argumentos de dependências são configuração privada do servidor.
// ipConfiavel deve ser obtido da infraestrutura autenticada, não de body,
// x-forwarded-for arbitrário nem de cabeçalhos controlados pelo cliente.
export async function prepararRespostaMfaIsolada(req, {
  banco, porIp, porDesafio, porConta, origemPermitida, ipConfiavel,
  assinarCookie, relogio = Date.now,
  notificar = evento => console.warn(JSON.stringify({categoria:'seguranca',evento})),
  modo = 'totp'
}) {
  let sessao;
  try {
    if (!['totp','recuperacao'].includes(modo)) return resposta(503);
    if (req.method !== 'POST') return resposta(405);
    if (!origemValida(origemPermitida)) return resposta(503);
    if (req.headers?.origin !== origemPermitida || req.headers?.['sec-fetch-site'] === 'cross-site') return resposta(403);
    // Checar configuração antes de consumir código/desafio.
    if (typeof process.env.SESSION_SECRET !== 'string' || Buffer.byteLength(process.env.SESSION_SECRET)<32 ||
        typeof assinarCookie !== 'function' || !isIP(ipConfiavel)) return resposta(503);
    const ip = await porIp.limit(ipConfiavel);
    if (typeof ip?.success !== 'boolean') return resposta(503);
    if (!ip.success) return resposta(429);

    const verificar = modo === 'recuperacao' ? recuperarMfaIsolado : verificarMfaIsolado;
    const r = await verificar(req.body,{banco,porDesafio,porConta,relogio});
    if (r.status !== 200) return resposta([400,401,429,503].includes(r.status)?r.status:503);
    if (!uuid(r.sessao?.adminId) || !uuid(r.sessao?.sid)) return resposta(503);
    sessao = r.sessao;
    const { adminId, sid } = sessao;
    const admin = confirmar(await banco.from('admins').select('id,username').eq('id',adminId).maybeSingle());
    if (!admin || admin.id !== adminId || typeof admin.username !== 'string' || !admin.username.trim()) throw Error('Conta indisponível');
    const cookie = assinarCookie({adminId, sid, username:admin.username});
    // A integração futura deve usar criarCookieSessao do auth.js, em produção.
    if (typeof cookie !== 'string' || !cookie.startsWith('admin_session=') ||
        /[\r\n]/.test(cookie) || !/; HttpOnly(?:;|$)/i.test(cookie) ||
        !/; Secure(?:;|$)/i.test(cookie) || !/; SameSite=Strict(?:;|$)/i.test(cookie)) throw Error('Cookie inválido');

    // Auditoria obrigatória para esta proposta, sem código TOTP nem desafio.
    confirmar(await banco.from('audit_logs').insert({
      admin_id:adminId,acao:modo === 'recuperacao' ? 'login_mfa_recuperacao' : 'login_mfa',recurso:'sessao',recurso_id:sid,detalhes:{}
    }));
    const ativa = confirmar(await banco.rpc('validar_sessao_ativa',{p_sid:sid,p_admin:adminId}));
    if (ativa !== true) {
      await compensar(banco,sessao,notificar);
      return resposta(ativa === false ? 401 : 503);
    }
    return {status:200,headers:{'Cache-Control':'no-store','Set-Cookie':cookie},body:{ok:true}};
  } catch {
    if (sessao) await compensar(banco,sessao,notificar);
    return resposta(503);
  }
}
