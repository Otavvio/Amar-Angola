import {test} from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {criptografarSegredo} from '../lib/mfa-crypto.js';
import {hashCodigoRecuperacao} from '../lib/mfa-recovery.js';
import {regenerarMfaIsolado} from '../lib/mfa-regeneracao-isolada.js';
const adminId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const password='senha-sintetica',codigo='287082',secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',ok=data=>({data,error:null});
const password_hash=await bcrypt.hash(password,4);
function montar(t){
 const old=process.env.MFA_ENCRYPTION_KEY;process.env.MFA_ENCRYPTION_KEY='ab'.repeat(32);
 t.after(()=>{if(old===undefined)delete process.env.MFA_ENCRYPTION_KEY;else process.env.MFA_ENCRYPTION_KEY=old;});
 const calls=[],mfa={admin_id:adminId,enabled_at:new Date(1000).toISOString(),secret_encrypted:criptografarSegredo(secret,adminId)};
 const res={validar_sessao_ativa:ok(true),admins:ok({id:adminId,password_hash}),admin_mfa:ok(mfa),regenerar_codigos_mfa:ok(true)};
 const banco={from(name){calls.push(['from',name]);return {select(){return this;},eq(k,v){calls.push(['eq',k,v]);return this;},async maybeSingle(){return res[name];}}},
 async rpc(name,args){calls.push(['rpc',name,args]);return typeof res[name]==='function'?res[name]():res[name];}};
 const deps={adminId,sid,password,codigo,banco,porConta:{async limit(v){calls.push(['limit',v]);return {success:true};}},relogio:()=>59000};
 return {calls,res,mfa,deps,run:(extra={})=>regenerarMfaIsolado({...deps,...extra})};
}
test('regeneração confirma sessão, senha bcrypt e TOTP e só transmite hashes',async t=>{
 const x=montar(t);const r=await x.run();assert.equal(r.status,200);assert.equal(r.reauthRequired,true);assert.equal(new Set(r.codigos).size,10);
 const args=x.calls.at(-1)[2];assert.deepEqual(args,{p_admin:adminId,p_sid:sid,p_cifrado:x.mfa.secret_encrypted,p_step:1,p_hashes:r.codigos.map(hashCodigoRecuperacao)});
 const serialized=JSON.stringify(x.calls);for(const s of [password,secret,...r.codigos])assert(!serialized.includes(s));
});
test('regeneração rejeita formato antes de I/O e limita conta',async t=>{
 const x=montar(t);assert.deepEqual(await x.run({password:'a'.repeat(73)}),{status:400});assert.deepEqual(x.calls,[]);
 assert.deepEqual(await x.run({porConta:{limit:async()=>({success:false})}}),{status:429});
 assert.deepEqual(await x.run({porConta:{limit:async()=>({success:'true'})}}),{status:503});
 assert.deepEqual(x.calls,[]);
});
test('regeneração rejeita sessão inativa ou resposta ambígua',async t=>{
 const x=montar(t);for(const v of [ok(false),ok('true'),{data:true,error:{}},ok(null)]){
  x.res.validar_sessao_ativa=v;assert.deepEqual(await x.run(),{status:v.data===false?401:503});
 }assert(!x.calls.some(c=>c[0]==='from'));
});
test('regeneração não consulta fator após senha incorreta',async t=>{
 const x=montar(t);assert.deepEqual(await x.run({password:'errado'}),{status:401});assert(!x.calls.some(c=>c[1]==='admin_mfa'));
});
test('regeneração rejeita fator inativo, código incorreto e cifra inválida',async t=>{
 const x=montar(t);assert.deepEqual(await x.run({codigo:'000000'}),{status:401});
 x.res.admin_mfa=ok({...x.mfa,enabled_at:null});assert.deepEqual(await x.run(),{status:401});
 x.res.admin_mfa=ok({...x.mfa,secret_encrypted:'x'});assert.deepEqual(await x.run(),{status:503});
 assert(!x.calls.some(c=>c[1]==='regenerar_codigos_mfa'));
});
test('regeneração não entrega códigos após falha ou resposta ambígua da RPC',async t=>{
 const x=montar(t);for(const v of [ok(false),ok('true'),{data:true,error:{}},()=>{throw Error('timeout');}]){
  x.res.regenerar_codigos_mfa=v;assert.deepEqual(await x.run(),{status:v?.data===false?401:503});
 }assert.equal(x.calls.filter(c=>c[1]==='regenerar_codigos_mfa').length,4);
});
