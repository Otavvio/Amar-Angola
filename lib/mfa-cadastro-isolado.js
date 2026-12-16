// Protótipo server-side; NÃO conectar às rotas nem usar com banco real.
// A sessão, senha recente e rate limits devem ser verificados pelo futuro handler.
import { randomBytes, createHash } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { criptografarSegredo, descriptografarSegredo } from './mfa-crypto.js';
import { validarPassoTotp } from './mfa-totp.js';
import { gerarCodigosRecuperacao, hashCodigoRecuperacao } from './mfa-recovery.js';

const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
function hashCadastro(token){
 if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))throw Error('Cadastro inválido');
 return createHash('sha256').update('amar-angola:mfa:enrollment:v1:'+token).digest('hex');
}
function resultado(r){
 if(!r||r.error!==null||!Object.hasOwn(r,'data'))throw Error('Banco indisponível');
 return r.data;
}
function confirmarBooleano(r){
 const v=resultado(r);
 if(typeof v!=='boolean')throw Error('Resposta inválida');
 return v;
}
// Contexto exclusivamente do servidor, obtido após sessão válida + senha recente.
export async function iniciarCadastroMfaIsolado({adminId,sid,username,banco}){
 try{
  if(!uuid(adminId)||!uuid(sid)||typeof username!=='string'||!username.trim()||username.length>100)return {status:400};
  const secret=new Secret({size:20});
  const token=randomBytes(32).toString('hex');
  const cifrado=criptografarSegredo(secret.base32,adminId);
  const uri=new TOTP({issuer:'Amar Angola',label:username,secret,algorithm:'SHA1',digits:6,period:30}).toString();
  if(!confirmarBooleano(await banco.rpc('iniciar_cadastro_mfa',{p_admin:adminId,p_sid:sid,p_hash:hashCadastro(token),p_cifrado:cifrado})))return {status:401};
  // Entrega somente via resposta no-store ao administrador reautenticado.
  return {status:200,cadastro:{token,uri}};
 }catch{return {status:503};}
}

export async function confirmarCadastroMfaIsolado({adminId,sid,token,codigo,banco,relogio=Date.now}){
 try{
  if(!uuid(adminId)||!uuid(sid)||typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token)||typeof codigo!=='string'||!/^[0-9]{6}$/.test(codigo))return {status:400};
  const hash=hashCadastro(token);
  const cadastro=resultado(await banco.from('admin_mfa_enrollment')
   .select('admin_id,session_id,token_hash,secret_encrypted,expires_at').eq('admin_id',adminId).maybeSingle());
  if(cadastro===null)return {status:401};
  if(!cadastro||typeof cadastro!=='object'||cadastro.admin_id!==adminId||!uuid(cadastro.session_id)||
   typeof cadastro.token_hash!=='string'||!/^[0-9a-f]{64}$/.test(cadastro.token_hash)||
   typeof cadastro.secret_encrypted!=='string'||typeof cadastro.expires_at!=='string'||!Number.isFinite(Date.parse(cadastro.expires_at)))return {status:503};
  const agora=relogio();
  if(!Number.isSafeInteger(agora)||agora<0)return {status:503};
  if(cadastro.session_id!==sid||cadastro.token_hash!==hash||Date.parse(cadastro.expires_at)<=agora)return {status:401};
  const passo=validarPassoTotp(descriptografarSegredo(cadastro.secret_encrypted,adminId),codigo,agora);
  if(passo===null)return {status:401};
  const codigos=gerarCodigosRecuperacao();
  const hashes=codigos.map(hashCodigoRecuperacao);
  if(!confirmarBooleano(await banco.rpc('confirmar_cadastro_mfa',{p_admin:adminId,p_sid:sid,p_hash:hash,
   p_cifrado:cadastro.secret_encrypted,p_step:passo,p_recovery:hashes})))return {status:401};
  // Só entregar os códigos após commit. Nunca persistir códigos em claro.
  // A transação revoga a sessão anterior; a interface deverá exigir novo login.
  return {status:200,codigos,reauthRequired:true};
 }catch{return {status:503};}
}
