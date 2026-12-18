// Protótipo privado. Nunca conectar à rota antes da homologação da proposta
// SQL e da camada de origem/IP/cookie. Não desativa o segundo fator.
import {hashDesafio} from './mfa-challenge.js';
import {hashCodigoRecuperacao} from './mfa-recovery.js';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const dataValida=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
function resultado(r){
 if(!r||r.error!==null||!Object.hasOwn(r,'data'))throw Error('Banco indisponível');
 return r.data;
}
async function limite(limiter,key){
 const r=await limiter.limit(key);
 if(typeof r?.success!=='boolean')throw Error('Limite indisponível');
 return r.success;
}
export async function recuperarMfaIsolado(body,{banco,porDesafio,porConta,relogio=Date.now}){
 try{
  let hash,codigoHash;
  try{hash=hashDesafio(body?.challenge);codigoHash=hashCodigoRecuperacao(body?.code);}
  catch{return {status:400};}
  if(!await limite(porDesafio,hash))return {status:429};
  const d=resultado(await banco.from('admin_mfa_challenges')
    .select('token_hash,admin_id,expires_at,consumed_at').eq('token_hash',hash).maybeSingle());
  if(d===null)return {status:401};
  if(!d||d.token_hash!==hash||!uuid(d.admin_id)||!dataValida(d.expires_at)||
     !(d.consumed_at===null||dataValida(d.consumed_at)))return {status:503};
  if(!await limite(porConta,d.admin_id))return {status:429};
  const agora=relogio();
  if(!Number.isSafeInteger(agora)||agora<0)return {status:503};
  if(d.consumed_at!==null||Date.parse(d.expires_at)<=agora)return {status:401};
  // SQL verifica fator ativo, desafio e código, consome ambos, revoga
  // sessões antigas, cria sessão e audita em transação única. Não repetir.
  const sid=resultado(await banco.rpc('criar_sessao_recuperacao_mfa',{
    p_hash:hash,p_admin:d.admin_id,p_codigo_hash:codigoHash
  }));
  if(sid===null)return {status:401};
  if(!uuid(sid))return {status:503};
  return {status:200,sessao:{adminId:d.admin_id,sid}};
 }catch{return {status:503};}
}
