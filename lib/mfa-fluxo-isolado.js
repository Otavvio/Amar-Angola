// Protótipo server-side, NÃO importado pelas rotas. Exige a proposta SQL
// de serialização homologada antes de qualquer integração ao login real.
import { validarEntradaMfa } from './mfa-validacao.js';
import { descriptografarSegredo } from './mfa-crypto.js';
import { validarPassoTotp } from './mfa-totp.js';

const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const dataValida = v => typeof v === 'string' && Number.isFinite(Date.parse(v));
const objeto = v => v !== null && typeof v === 'object' && !Array.isArray(v);

async function limite(limiter, key) {
  const r = await limiter.limit(key);
  if (typeof r?.success !== 'boolean') throw Error('Resposta inválida');
  return r.success;
}

function resultado(r) {
  if (!objeto(r) || r.error !== null || !Object.hasOwn(r, 'data')) throw Error('Banco indisponível');
  return r.data;
}

// retorno interno: não serializar a sessão no HTTP, nem usar como cookie.
// Origem, limitação IP e assinatura do cookie ficam com o futuro handler.
export async function verificarMfaIsolado(body, { banco, porDesafio, porConta, relogio = Date.now }) {
  try {
    const entrada = validarEntradaMfa(body);
    if (!entrada) return { status: 400 };
    const { hash, code } = entrada;

    if (!await limite(porDesafio, hash)) return { status: 429 };
    const desafio = resultado(await banco.from('admin_mfa_challenges')
      .select('token_hash,admin_id,expires_at,consumed_at').eq('token_hash', hash).maybeSingle());
    if (desafio === null) return { status: 401 };
    if (!objeto(desafio) || desafio.token_hash !== hash || !uuid(desafio.admin_id) ||
        !dataValida(desafio.expires_at) ||
        !(desafio.consumed_at === null || dataValida(desafio.consumed_at))) throw Error('Desafio inválido');

    const adminId = desafio.admin_id;
    if (!await limite(porConta, adminId)) return { status: 429 };
    if (desafio.consumed_at !== null) return { status: 401 };
    const fator = resultado(await banco.from('admin_mfa')
      .select('admin_id,enabled_at,secret_encrypted').eq('admin_id', adminId).maybeSingle());
    if (fator === null) return { status: 401 };
    if (!objeto(fator) || fator.admin_id !== adminId ||
        !(fator.enabled_at === null || dataValida(fator.enabled_at)) ||
        typeof fator.secret_encrypted !== 'string') throw Error('Fator inválido');
    if (fator.enabled_at === null) return { status: 401 };

    // Relógio do servidor, após leituras/limitação; a RPC revalida a janela
    // e o desafio sob bloqueio. Não confiar no relógio ou conta do body.
    const agora = relogio();
    if (!Number.isSafeInteger(agora) || agora < 0) throw Error('Relógio inválido');
    if (Date.parse(desafio.expires_at) <= agora || Date.parse(fator.enabled_at) > agora) return { status: 401 };
    const segredo = descriptografarSegredo(fator.secret_encrypted, adminId);
    const passo = validarPassoTotp(segredo, code, agora);
    if (passo === null) return { status: 401 };

    // Único caminho de sucesso: RPC transacional. Nunca repetir RPC em caso
    // de erro ambíguo; pode ter confirmado no banco sem resposta ao cliente.
    const sid = resultado(await banco.rpc('criar_sessao_totp', {
      p_hash: hash, p_admin: adminId, p_step: passo
    }));
    if (sid === null) return { status: 401 };
    if (!uuid(sid)) throw Error('Sessão inválida');
    return { status: 200, sessao: { adminId, sid } };
  } catch {
    return { status: 503 };
  }
}
