// Protótipo privado; adminId e sid vêm de sessão previamente verificada.
// Origem, limite IP e autenticação do cookie são controles do futuro handler.
import bcrypt from 'bcryptjs';
import {descriptografarSegredo} from './mfa-crypto.js';
import {validarPassoTotp} from './mfa-totp.js';
import {gerarCodigosRecuperacao,hashCodigoRecuperacao} from './mfa-recovery.js';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
function resultado(r){
 if(!r||r.error!==null||!Object.hasOwn(r,'data'))throw Error('Banco indisponível');
 return r.data;
}
function booleano(r){const v=resultado(r);if(typeof v!=='boolean')throw Error('Resposta inválida');return v;}
export async function regenerarMfaIsolado({adminId,sid,password,codigo,banco,porConta,relogio=Date.now}){
 try{
  if(!uuid(adminId)||!uuid(sid)||typeof password!=='string'||!password||Buffer.byteLength(password,'utf8')>72||
    typeof codigo!=='string'||!/^[0-9]{6}$/.test(codigo))return {status:400};
  const limite=await porConta.limit(adminId);
  if(typeof limite?.success!=='boolean')return {status:503};
  if(!limite.success)return {status:429};
  if(!booleano(await banco.rpc('validar_sessao_ativa',{p_sid:sid,p_admin:adminId})))return {status:401};
  const admin=resultado(await banco.from('admins').select('id,password_hash').eq('id',adminId).maybeSingle());
  if(admin===null)return {status:401};
  if(!admin||admin.id!==adminId||typeof admin.password_hash!=='string'||admin.password_hash.length!==60)return {status:503};
  if(!await bcrypt.compare(password,admin.password_hash))return {status:401};
  const mfa=resultado(await banco.from('admin_mfa').select('admin_id,enabled_at,secret_encrypted').eq('admin_id',adminId).maybeSingle());
  if(mfa===null)return {status:401};
  if(!mfa||mfa.admin_id!==adminId||!(mfa.enabled_at===null||(typeof mfa.enabled_at==='string'&&Number.isFinite(Date.parse(mfa.enabled_at))))||
    typeof mfa.secret_encrypted!=='string')return {status:503};
  if(mfa.enabled_at===null)return {status:401};
  const agora=relogio();
  if(!Number.isSafeInteger(agora)||agora<0)return {status:503};
  if(Date.parse(mfa.enabled_at)>agora)return {status:401};
  const passo=validarPassoTotp(descriptografarSegredo(mfa.secret_encrypted,adminId),codigo,agora);
  if(passo===null)return {status:401};
  const codigos=gerarCodigosRecuperacao();
  if(!booleano(await banco.rpc('regenerar_codigos_mfa',{p_admin:adminId,p_sid:sid,p_cifrado:mfa.secret_encrypted,
    p_step:passo,p_hashes:codigos.map(hashCodigoRecuperacao)})))return {status:401};
  // Entregar uma vez, só após confirmação. Todas as sessões foram revogadas.
  return {status:200,codigos,reauthRequired:true};
 }catch{return {status:503};}
}
