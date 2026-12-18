import {test} from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {parse} from 'cookie';
import {URI} from 'otpauth';
import {hashDesafio} from '../lib/mfa-challenge.js';
import {hashCodigoRecuperacao} from '../lib/mfa-recovery.js';
import {controlarMfaIsolado} from '../lib/mfa-controlador-isolado.js';
const env={SUPABASE_URL:'https://teste.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-key'};
const prev=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
const {criarCookieSessao,limparCookieSessao}=await import('../lib/auth.js');
for(const [k,v] of Object.entries(prev)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
const adminId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',sid2='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const password='senha-sintetica',password_hash=await bcrypt.hash(password,4),key='synthetic-session-key-for-tests-only-12345',origem='https://teste.invalid';
const ok=data=>({data,error:null});
function montar(t){
 const vars={NODE_ENV:'production',SESSION_SECRET:key,MFA_ENCRYPTION_KEY:'ab'.repeat(32)};
 const old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));Object.assign(process.env,vars);
 t.after(()=>{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 const calls=[],state={active:true,sid,pending:null,factor:null,hashes:[],challenge:null,now:59000};
 const banco={
  from(name){calls.push(['from',name]);return {select(){return this;},eq(){return this;},async maybeSingle(){
   return ok(name==='admins'?{id:adminId,username:'admin-sintetico',password_hash}:name==='admin_mfa_enrollment'?state.pending:name==='admin_mfa'?state.factor:state.challenge);
  },async insert(v){calls.push(['audit',v]);return ok(null);}}},
  async rpc(name,args){calls.push(['rpc',name,args]);switch(name){
   case 'validar_sessao_ativa':return ok(state.active&&args.p_sid===state.sid);
   case 'iniciar_cadastro_mfa':state.pending={admin_id:args.p_admin,session_id:args.p_sid,token_hash:args.p_hash,secret_encrypted:args.p_cifrado,expires_at:new Date(120000).toISOString()};return ok(true);
   case 'confirmar_cadastro_mfa':state.factor={admin_id:adminId,enabled_at:new Date(59000).toISOString(),secret_encrypted:state.pending.secret_encrypted};state.pending=null;state.hashes=args.p_recovery;state.active=false;return ok(true);
   case 'criar_sessao_totp':state.active=true;state.sid=sid2;return ok(sid2);
   case 'criar_sessao_recuperacao_mfa':if(!state.hashes.includes(args.p_codigo_hash))return ok(null);state.hashes=state.hashes.filter(h=>h!==args.p_codigo_hash);state.active=true;state.sid=sid2;state.challenge.consumed_at=new Date(state.now).toISOString();return ok(sid2);
   case 'regenerar_codigos_mfa':state.hashes=args.p_hashes;state.active=false;return ok(true);
   default:throw Error('RPC inesperada');
  }}
 };
 const lim=name=>({async limit(v){calls.push(['limit',name,v]);return {success:true};}});
 const deps={banco,porIp:lim('ip'),porConta:lim('conta'),porDesafio:lim('desafio'),origemPermitida:origem,ipConfiavel:'192.0.2.1',
  verificarSessao:async(req,opts)=>{assert.equal(opts.strict,true);return state.active?{adminId,sid:state.sid}:null;},
  assinarCookie:criarCookieSessao,limparCookie:limparCookieSessao,relogio:()=>state.now};
 const req={method:'POST',headers:{origin:origem,'sec-fetch-site':'same-origin'}};
 const run=(acao,body,extra={})=>controlarMfaIsolado(acao,{...req,body,...extra},deps);
 return {state,calls,deps,run};
}
test('controlador integra cadastro, confirmação, recuperação e regeneração com dados sintéticos',async t=>{
 const x=montar(t);const a=await x.run('cadastro-iniciar',{password,adminId:sid2,username:'forjado'});assert.equal(a.status,200);
 assert.equal(a.headers['Cache-Control'],'no-store');assert.equal(x.state.pending.admin_id,adminId);
 const {token,uri}=a.body.cadastro,totp=URI.parse(uri);
 const b=await x.run('cadastro-confirmar',{password,token,codigo:totp.generate({timestamp:59000})});
 assert.equal(b.status,200);assert.equal(b.body.reauthRequired,true);assert.match(b.headers['Set-Cookie'],/Max-Age=0/);assert.equal(x.state.active,false);
 assert.deepEqual(x.state.hashes,b.body.codigos.map(hashCodigoRecuperacao));
 const challenge='a'.repeat(64);x.state.now=89000;x.state.challenge={token_hash:hashDesafio(challenge),admin_id:adminId,expires_at:new Date(120000).toISOString(),consumed_at:null};
 const c=await x.run('recuperacao',{challenge,code:b.body.codigos[0],modo:'totp'});
 assert.equal(c.status,200);assert.deepEqual(c.body,{ok:true});const payload=jwt.verify(parse(c.headers['Set-Cookie']).admin_session,key,{algorithms:['HS256']});
 assert.equal(payload.sid,sid2);assert.equal(payload.adminId,adminId);
 assert(!x.state.hashes.includes(hashCodigoRecuperacao(b.body.codigos[0])));
 assert.equal(x.calls.find(v=>v[0]==='audit')[1].acao,'login_mfa_recuperacao');
 const d=await x.run('regenerar',{password,codigo:totp.generate({timestamp:89000})});
 assert.equal(d.status,200);assert.match(d.headers['Set-Cookie'],/Max-Age=0/);assert.equal(x.state.active,false);
 assert.deepEqual(x.state.hashes,d.body.codigos.map(hashCodigoRecuperacao));
});
test('controlador bloqueia ações desconhecidas, GET e origem cruzada sem efeitos',async t=>{
 const x=montar(t);
 assert.equal((await x.run('desativar',{password})).status,400);
 assert.equal((await x.run('cadastro-iniciar',{password},{method:'GET'})).status,405);
 assert.equal((await x.run('cadastro-iniciar',{password},{headers:{origin:'https://outro.invalid'}})).status,403);
 assert.deepEqual(x.calls,[]);
});
test('controlador não confia em identidade do corpo nem inicia sem sessão',async t=>{
 const x=montar(t);x.state.active=false;
 assert.equal((await x.run('cadastro-iniciar',{password,adminId,sid})).status,401);
 assert(!x.calls.some(v=>v[0]==='rpc'||v[0]==='from'));
});
test('controlador exige senha novamente na confirmação e não altera cadastro',async t=>{
 const x=montar(t);const a=await x.run('cadastro-iniciar',{password});const {token,uri}=a.body.cadastro;
 const r=await x.run('cadastro-confirmar',{password:'errado',token,codigo:URI.parse(uri).generate({timestamp:59000})});
 assert.equal(r.status,401);assert(!r.headers['Set-Cookie']);assert(x.state.pending);assert(!x.state.factor);
});
test('controlador bloqueia antes da mutação se cookie de expiração inválido',async t=>{
 const x=montar(t);const a=await x.run('cadastro-iniciar',{password});x.deps.limparCookie=()=>null;
 const r=await x.run('cadastro-confirmar',{password,token:a.body.cadastro.token,codigo:'000000'});
 assert.equal(r.status,503);assert(x.state.pending);assert(!x.calls.some(v=>v[1]==='confirmar_cadastro_mfa'));
});
test('controlador falha fechado em Redis malformado e verifica origem em recuperação',async t=>{
 const x=montar(t);x.deps.porIp={limit:async()=>({success:'true'})};
 assert.equal((await x.run('regenerar',{password,codigo:'123456'})).status,503);
 assert.equal((await x.run('recuperacao',{challenge:'a'.repeat(64),code:'x'},{headers:{origin:'https://outro.invalid'}})).status,403);
 assert.deepEqual(x.calls,[]);
});

test('controlador seleciona TOTP pelo roteamento e ignora modo injetado pelo corpo',async t=>{
 const x=montar(t);const a=await x.run('cadastro-iniciar',{password});
 const {token,uri}=a.body.cadastro;const totp=URI.parse(uri);
 await x.run('cadastro-confirmar',{password,token,codigo:totp.generate({timestamp:59000})});
 const challenge='b'.repeat(64);x.state.now=89000;x.state.challenge={token_hash:hashDesafio(challenge),admin_id:adminId,expires_at:new Date(120000).toISOString(),consumed_at:null};
 const r=await x.run('totp',{challenge,code:totp.generate({timestamp:89000}),modo:'recuperacao'});
 assert.equal(r.status,200);assert(x.calls.some(v=>v[1]==='criar_sessao_totp'));
 assert(!x.calls.some(v=>v[1]==='criar_sessao_recuperacao_mfa'));
});
