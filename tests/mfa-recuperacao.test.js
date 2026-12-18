import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashDesafio} from '../lib/mfa-challenge.js';
import {hashCodigoRecuperacao} from '../lib/mfa-recovery.js';
import {recuperarMfaIsolado} from '../lib/mfa-recuperacao-isolada.js';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const body={challenge:'a'.repeat(64),code:'1234-5678-90AB-CDEF-1234-5678-90AB-CDEF'};
const hash=hashDesafio(body.challenge),codigoHash=hashCodigoRecuperacao(body.code),ok=data=>({data,error:null});
function montar(){
 const d={token_hash:hash,admin_id:id,expires_at:new Date(120000).toISOString(),consumed_at:null};
 const respostas={d:ok(d),rpc:ok(sid)},calls=[];
 const banco={from(name){calls.push(['from',name]);return {select(v){calls.push(['select',v]);return this;},eq(k,v){calls.push(['eq',k,v]);return this;},async maybeSingle(){return respostas.d;}}},
 async rpc(name,args){calls.push(['rpc',name,args]);return typeof respostas.rpc==='function'?respostas.rpc():respostas.rpc;}};
 const lim=k=>({async limit(v){calls.push([k,v]);return {success:true};}});
 const deps={banco,porDesafio:lim('desafio'),porConta:lim('conta'),relogio:()=>59000};
 return {d,respostas,calls,deps,run:(v=body)=>recuperarMfaIsolado(v,deps)};
}
test('recuperação usa hashes e conta do desafio, não valores do cliente',async()=>{
 const x=montar();assert.deepEqual(await x.run({...body,adminId:sid}),{status:200,sessao:{adminId:id,sid}});
 assert.deepEqual(x.calls,[['desafio',hash],['from','admin_mfa_challenges'],['select','token_hash,admin_id,expires_at,consumed_at'],['eq','token_hash',hash],['conta',id],['rpc','criar_sessao_recuperacao_mfa',{p_hash:hash,p_admin:id,p_codigo_hash:codigoHash}]]);
 assert(!JSON.stringify(x.calls).includes(body.code));assert(!JSON.stringify(x.calls).includes(body.challenge));
});
test('recuperação rejeita formatos antes de I/O',async()=>{
 const x=montar();for(const v of [null,{}, {...body,code:'123456'}, {...body,challenge:'x'}])assert.deepEqual(await x.run(v),{status:400});
 assert.deepEqual(x.calls,[]);
});
test('recuperação bloqueia limites excedidos e falhas Redis',async()=>{
 const x=montar();x.deps.porDesafio={limit:async()=>({success:false})};assert.deepEqual(await x.run(),{status:429});
 x.deps.porDesafio={limit:async()=>({success:'true'})};assert.deepEqual(await x.run(),{status:503});
 x.deps.porDesafio={limit:async()=>({success:true})};x.deps.porConta={limit:async()=>({success:false})};assert.deepEqual(await x.run(),{status:429});
 x.deps.porConta={limit:async()=>{throw Error('offline');}};assert.deepEqual(await x.run(),{status:503});
 assert(!x.calls.some(c=>c[0]==='rpc'));
});
test('recuperação rejeita desafio inexistente, expirado, consumido ou divergente',async()=>{
 const x=montar();
 for(const d of [null,{...x.d,expires_at:new Date(59000).toISOString()},{...x.d,consumed_at:new Date(1000).toISOString()}]){
  x.respostas.d=ok(d);assert.deepEqual(await x.run(),{status:401});
 }
 for(const d of [{...x.d,token_hash:'c'.repeat(64)},{...x.d,admin_id:'x'},{...x.d,expires_at:'x'}]){
  x.respostas.d=ok(d);assert.deepEqual(await x.run(),{status:503});
 }
 assert(!x.calls.some(c=>c[0]==='rpc'));
});
test('recuperação não entrega sessão em retorno negativo, malformado ou ambíguo',async()=>{
 const x=montar();for(const v of [ok(null),ok(true),ok('x'),{data:sid,error:{}},{}]){
  x.respostas.rpc=v;assert.deepEqual(await x.run(),{status:v.data===null?401:503});
 }
 x.respostas.rpc=()=>{throw Error('timeout');};assert.deepEqual(await x.run(),{status:503});
 assert.equal(x.calls.filter(c=>c[0]==='rpc').length,6);
});
test('recuperação simulada concorrente aceita somente retorno UUID da transação',async()=>{
 const x=montar();let used=false;x.respostas.rpc=()=>{if(used)return ok(null);used=true;return ok(sid);};
 const r=await Promise.all([x.run(),x.run()]);assert.deepEqual(r.map(v=>v.status).sort(),[200,401]);assert.equal(r.filter(v=>v.sessao).length,1);
});
