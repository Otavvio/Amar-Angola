import { protegerMutacao, auditar } from '../lib/security.js';
import bcrypt from 'bcryptjs';
import { supabaseAdmin } from '../lib/supabase.js';
import { criarCookieSessao } from '../lib/auth.js';
import { gerarDesafio } from '../lib/mfa-challenge.js';
import { createHash } from 'node:crypto';
import { loginRatelimit, loginAccountRatelimit } from '../lib/ratelimit.js';

function eventoLogin(evento){console.warn(JSON.stringify({categoria:'seguranca',evento}));}

export default async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ erro: 'Método não permitido' });
  }

  if (!protegerMutacao(req,res)) return;
  const forwarded = process.env.VERCEL === '1' ? req.headers['x-vercel-forwarded-for'] : undefined;
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') || req.socket?.remoteAddress || 'desconhecido';

  let success;
  try { ({success} = await loginRatelimit.limit(ip)); if(typeof success!=='boolean')throw new Error('Resposta inválida do limitador'); } catch { return res.status(503).json({erro: 'Login temporariamente indisponível'}); }
  if (!success) {
    eventoLogin('login_limite_ip');
    return res.status(429).json({
      erro: 'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
    });
  }

  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || username.length > 100 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ erro: 'Usuário e senha são obrigatórios' });
  }

  const accountKey = createHash('sha256').update(username.trim().toLowerCase()).digest('hex');
  try {
    const account = await loginAccountRatelimit.limit(accountKey);
    if (typeof account?.success!=='boolean')throw new Error('Resposta inválida do limitador');
    if (account.success===false) {eventoLogin('login_limite_conta');return res.status(429).json({erro:'Muitas tentativas de login. Aguarde e tente novamente.'});}
  } catch { return res.status(503).json({erro:'Login temporariamente indisponível'}); }

  try {
  const { data: admin, error } = await supabaseAdmin
    .from('admins')
    .select('id, username, password_hash')
    .eq('username', username)
    .maybeSingle();

  // Mensagem genérica de propósito: não revelar se foi o usuário ou a
  // senha que estava errada.
  if (error !== null || !(admin===null || (admin && typeof admin==='object' && typeof admin.id==='string' && admin.id && typeof admin.username==='string' && admin.username && typeof admin.password_hash==='string' && admin.password_hash))) return res.status(503).json({erro:'Login temporariamente indisponível'});
  if (!admin) {
    await bcrypt.hash(password,12);
    eventoLogin('login_credenciais_invalidas');
    return res.status(401).json({ erro: 'Credenciais inválidas' });
  }

  const senhaOk = await bcrypt.compare(password, admin.password_hash);
  if (!senhaOk) {
    eventoLogin('login_credenciais_invalidas');
    return res.status(401).json({ erro: 'Credenciais inválidas' });
  }

  // Não emitir sessão para contas com segundo fator ativo.
  try {
    const {data:mfa,error:mfaError}=await supabaseAdmin.from('admin_mfa').select('enabled_at').eq('admin_id',admin.id).maybeSingle();
    if(mfaError!==null || !(mfa===null || (mfa && typeof mfa==='object' && (mfa.enabled_at===null || (typeof mfa.enabled_at==='string' && mfa.enabled_at.length>0)))))throw new Error('MFA indisponível');
    if(mfa?.enabled_at){
      const {token,hash}=gerarDesafio();
      const {error:challengeError}=await supabaseAdmin.from('admin_mfa_challenges').insert({token_hash:hash,admin_id:admin.id});
      if(challengeError!==null)throw new Error('Desafio indisponível');
      res.setHeader('Cache-Control','no-store');
      return res.status(202).json({mfa_required:true,challenge:token});
    }
  }catch{return res.status(503).json({erro:'Login temporariamente indisponível'});}
  const {data: session,error: sessionError} = await supabaseAdmin.from('admin_sessions').insert({admin_id:admin.id,expires_at:new Date(Date.now()+28800000).toISOString()}).select('id').single();
  if (sessionError !== null || !session || typeof session.id!=='string' || !session.id) return res.status(503).json({erro:'Não foi possível iniciar sessão'});
  res.setHeader('Cache-Control','no-store');
  res.setHeader(
    'Set-Cookie',
    criarCookieSessao({ adminId: admin.id, username: admin.username, sid: session.id })
  );
  await auditar(admin.id,'login','sessao',session.id);
  return res.status(200).json({ ok: true });
  } catch {
    eventoLogin('login_falha_backend');
    return res.status(503).json({erro:'Login temporariamente indisponível'});
  }
}
