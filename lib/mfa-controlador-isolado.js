// Controlador PROPOSTO, sem importação por api/. Não é um endpoint.
// A ação vem do roteamento futuro do servidor, nunca do JSON do cliente.
import {isIP} from 'node:net';
import bcrypt from 'bcryptjs';
import {prepararRespostaMfaIsolada} from './mfa-emissao-isolada.js';
import {iniciarCadastroMfaIsolado,confirmarCadastroMfaIsolado} from './mfa-cadastro-isolado.js';
import {regenerarMfaIsolado} from './mfa-regeneracao-isolada.js';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const msg={400:'Formato inválido',401:'Verificação inválida ou expirada',403:'Origem não autorizada',405:'Método não permitido',429:'Muitas tentativas',503:'Verificação temporariamente indisponível'};
const erro=status=>({status,headers:{'Cache-Control':'no-store'},body:{erro:msg[status]??msg[503]}});
function origemValida(v){try{const u=new URL(v);return u.protocol==='https:'&&u.origin===v;}catch{return false;}}
function limparValido(v){return typeof v==='string'&&v.startsWith('admin_session=;')&&!/[\r\n]/.test(v)&&
 /; Max-Age=0(?:;|$)/i.test(v)&&/; Path=\/(?:;|$)/i.test(v)&&/; HttpOnly(?:;|$)/i.test(v)&&/; Secure(?:;|$)/i.test(v)&&/; SameSite=Strict(?:;|$)/i.test(v);}
export async function controlarMfaIsolado(acao,req,deps){
 try{
  if(!['totp','recuperacao','cadastro-iniciar','cadastro-confirmar','regenerar'].includes(acao))return erro(400);
  if(acao==='totp'||acao==='recuperacao')return await prepararRespostaMfaIsolada(req,{...deps,modo:acao});
  const {banco,porIp,porConta,origemPermitida,ipConfiavel,verificarSessao,limparCookie,relogio=Date.now}=deps;
  if(req.method!=='POST')return erro(405);
  if(!origemValida(origemPermitida)||!isIP(ipConfiavel))return erro(503);
  if(req.headers?.origin!==origemPermitida||req.headers?.['sec-fetch-site']==='cross-site')return erro(403);
  if(typeof process.env.SESSION_SECRET!=='string'||Buffer.byteLength(process.env.SESSION_SECRET)<32)return erro(503);
  const ip=await porIp.limit(ipConfiavel);
  if(typeof ip?.success!=='boolean')return erro(503);
  if(!ip.success)return erro(429);
  const sessao=await verificarSessao(req,{strict:true});
  if(sessao===null)return erro(401);
  if(!uuid(sessao?.adminId)||!uuid(sessao?.sid))return erro(503);
  const {adminId,sid}=sessao;
  const {password,codigo,token}=req.body??{};
  if(typeof password!=='string'||!password||Buffer.byteLength(password,'utf8')>72)return erro(400);
  // Valide o cookie de expiração antes de uma transação que revoga a sessão.
  const expirar=acao==='cadastro-iniciar'?null:limparCookie();
  if(acao!=='cadastro-iniciar'&&!limparValido(expirar))return erro(503);
  let r;
  if(acao==='regenerar'){
   // O helper exige sessão vigente, senha e TOTP novo. Limita por conta.
   r=await regenerarMfaIsolado({adminId,sid,password,codigo,banco,porConta,relogio});
  }else{
   // Reautenticação por senha em ambas as etapas (não confiar em senha recente enviada pelo cliente).
   const conta=await porConta.limit(adminId);
   if(typeof conta?.success!=='boolean')return erro(503);
   if(!conta.success)return erro(429);
   const a=await banco.from('admins').select('id,username,password_hash').eq('id',adminId).maybeSingle();
   if(a?.error!==null||!Object.hasOwn(a,'data'))return erro(503);
   if(a.data===null)return erro(401);
   if(a.data?.id!==adminId||typeof a.data.username!=='string'||!a.data.username.trim()||
      typeof a.data.password_hash!=='string'||a.data.password_hash.length!==60)return erro(503);
   if(!await bcrypt.compare(password,a.data.password_hash))return erro(401);
   r=acao==='cadastro-iniciar'
     ?await iniciarCadastroMfaIsolado({adminId,sid,username:a.data.username,banco})
     :await confirmarCadastroMfaIsolado({adminId,sid,token,codigo,banco,relogio});
  }
  if(r.status!==200)return erro([400,401,429,503].includes(r.status)?r.status:503);
  if(acao==='cadastro-iniciar')return {status:200,headers:{'Cache-Control':'no-store'},body:{cadastro:r.cadastro}};
  // Códigos em claro somente no corpo da resposta no-store, nunca em logs.
  return {status:200,headers:{'Cache-Control':'no-store','Set-Cookie':expirar},body:{codigos:r.codigos,reauthRequired:true}};
 }catch{return erro(503);}
}
