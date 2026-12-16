import {test} from 'node:test';
import assert from 'node:assert/strict';
import {URI} from 'otpauth';
import {descriptografarSegredo} from '../lib/mfa-crypto.js';
import {hashCodigoRecuperacao} from '../lib/mfa-recovery.js';
import {iniciarCadastroMfaIsolado,confirmarCadastroMfaIsolado} from '../lib/mfa-cadastro-isolado.js';
const adminId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outro='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const agora=59000;
const ok=data=>({data,error:null});
function fixture(t){
 const old=process.env.MFA_ENCRYPTION_KEY;process.env.MFA_ENCRYPTION_KEY='ab'.repeat(32);
 t.after(()=>{if(old===undefined)delete process.env.MFA_ENCRYPTION_KEY;else process.env.MFA_ENCRYPTION_KEY=old;});
 let pending=null;const calls=[];const state={start:ok(true),confirm:ok(true)};
 const banco={
  async rpc(name,args){calls.push({name,args});
   if(name==='iniciar_cadastro_mfa'){
    if(state.start?.data===true&&state.start?.error===null)pending={admin_id:args.p_admin,session_id:args.p_sid,token_hash:args.p_hash,secret_encrypted:args.p_cifrado,expires_at:new Date(120000).toISOString()};
    return state.start;
   }
   return state.confirm;
  },
  from(table){assert.equal(table,'admin_mfa_enrollment');return {select(){return this;},eq(k,v){assert.equal(k,'admin_id');assert.equal(v,adminId);return this;},async maybeSingle(){return ok(pending);}};}
 };
 return {state,calls,get pending(){return pending;},start:(extra={})=>iniciarCadastroMfaIsolado({adminId,sid,username:'admin-sintetico',banco,...extra}),
 confirm:(extra)=>confirmarCadastroMfaIsolado({adminId,sid,banco,relogio:()=>agora,...extra})};
}
test('cadastro gera segredo TOTP aleatório, URI interoperável e persiste apenas cifra/hash',async t=>{
 const x=fixture(t);const a=await x.start();assert.equal(a.status,200);const p=x.pending;
 const totp=URI.parse(a.cadastro.uri);assert.equal(totp.issuer,'Amar Angola');assert.equal(totp.digits,6);assert.equal(totp.period,30);
 assert.equal(totp.secret.bytes.length,20);assert.equal(descriptografarSegredo(p.secret_encrypted,adminId),totp.secret.base32);
 assert.notEqual(a.cadastro.token,p.token_hash);assert(!JSON.stringify(x.calls).includes(totp.secret.base32));
 const b=await x.start();assert.notEqual(a.cadastro.token,b.cadastro.token);assert.notEqual(a.cadastro.uri,b.cadastro.uri);
});
test('cadastro não entrega URI se transação falha ou retorna resposta ambígua',async t=>{
 const x=fixture(t);for(const v of [ok(false),ok('true'),{data:true,error:{}},null]){
  x.state.start=v;assert.deepEqual(await x.start(),{status:v?.data===false?401:503});
 }
});
test('confirmação gera exatamente dez hashes únicos e entrega códigos somente após commit',async t=>{
 const x=fixture(t);const a=await x.start();const token=a.cadastro.token;const codigo=URI.parse(a.cadastro.uri).generate({timestamp:agora});
 const r=await x.confirm({token,codigo});assert.equal(r.status,200);assert.equal(r.reauthRequired,true);
 assert.equal(new Set(r.codigos).size,10);const args=x.calls.at(-1).args;
 assert.equal(args.p_step,1);assert.equal(args.p_cifrado,x.pending.secret_encrypted);assert.equal(args.p_hash,x.pending.token_hash);
 assert.deepEqual(args.p_recovery,r.codigos.map(hashCodigoRecuperacao));for(const c of r.codigos)assert(!JSON.stringify(args).includes(c));
});
test('confirmação não chama RPC para sessão, token, código ou validade incorretos',async t=>{
 const x=fixture(t);const a=await x.start();const token=a.cadastro.token;const codigo=URI.parse(a.cadastro.uri).generate({timestamp:agora});
 for(const extra of [{sid:outro},{token:'c'.repeat(64)},{codigo:codigo==='000000'?'111111':'000000'},{relogio:()=>120000}]){
  assert.deepEqual(await x.confirm({token,codigo,...extra}),{status:401});
 }
 assert.equal(x.calls.length,1);
});
test('confirmação não entrega códigos quando commit negativo, erro ou retorno não booleano',async t=>{
 const x=fixture(t);const a=await x.start();const token=a.cadastro.token;const codigo=URI.parse(a.cadastro.uri).generate({timestamp:agora});
 for(const v of [ok(false),ok('true'),{data:true,error:{}},null]){
  x.state.confirm=v;assert.deepEqual(await x.confirm({token,codigo}),{status:v?.data===false?401:503});
 }
 assert.equal(x.calls.length,5);
});
test('confirmação usa hash de domínio distinto do desafio de login',async t=>{
 const x=fixture(t);const a=await x.start();const {hashDesafio}=await import('../lib/mfa-challenge.js');
 assert.notEqual(x.pending.token_hash,hashDesafio(a.cadastro.token));
});
