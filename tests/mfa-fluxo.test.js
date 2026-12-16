import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { hashDesafio } from '../lib/mfa-challenge.js';
import { criptografarSegredo } from '../lib/mfa-crypto.js';
import { verificarMfaIsolado } from '../lib/mfa-fluxo-isolado.js';

const adminId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sid = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outro = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const desafio = 'a'.repeat(64), hash = hashDesafio(desafio);
const body = { challenge: desafio, code: '287082' };
const agora = 59000;
const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const ok = data => ({data, error:null});
const falha = {error:{message:'falha sintética'},data:null};
const indisponivel = {status:503};
const rejeitado = {status:401};
const sucesso = {status:200,sessao:{adminId,sid}};
const iso = n => new Date(n).toISOString();

function montar(t, config={}) {
  const antes=process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY='ab'.repeat(32);
  t.after(()=>{if(antes===undefined)delete process.env.MFA_ENCRYPTION_KEY;else process.env.MFA_ENCRYPTION_KEY=antes;});
  const d={token_hash:hash,admin_id:adminId,expires_at:iso(120000),consumed_at:null};
  const f={admin_id:adminId,enabled_at:iso(1000),secret_encrypted:criptografarSegredo(secret,adminId)};
  const respostas={d:ok(d),f:ok(f),rpc:ok(sid)};
  const chamadas=[];
  const banco={
    from(tabela) {
      chamadas.push(['from',tabela]);
      return {select(colunas){chamadas.push(['select',colunas]);return this;},
        eq(coluna,valor){chamadas.push(['eq',coluna,valor]);return this;},
        async maybeSingle(){return tabela==='admin_mfa_challenges'?respostas.d:respostas.f;}};
    },
    async rpc(nome,args){chamadas.push(['rpc',nome,args]);return typeof respostas.rpc==='function'?respostas.rpc():respostas.rpc;}
  };
  const limiter=(tipo)=>({async limit(key){chamadas.push([tipo,key]);return {success:true};}});
  const deps={banco,porDesafio:limiter('desafio'),porConta:limiter('conta'),relogio:()=>agora,...config};
  const executar=(b=body)=>verificarMfaIsolado(b,deps);
  return {d,f,respostas,chamadas,deps,executar};
}

test('fluxo isolado usa conta do desafio, hash e passo exato, somente após os dois limites', async t=>{
  const x=montar(t);
  assert.deepEqual(await x.executar({...body,adminId:outro,step:0,timestamp:0}),sucesso);
  assert.deepEqual(x.chamadas,[
    ['desafio',hash],['from','admin_mfa_challenges'],['select','token_hash,admin_id,expires_at,consumed_at'],['eq','token_hash',hash],
    ['conta',adminId],['from','admin_mfa'],['select','admin_id,enabled_at,secret_encrypted'],['eq','admin_id',adminId],
    ['rpc','criar_sessao_totp',{p_hash:hash,p_admin:adminId,p_step:1}]
  ]);
});

test('fluxo isolado bloqueia formato de entrada antes de I/O',async t=>{
  const x=montar(t);
  for(const b of [null,{}, {...body,code:287082},{...body,challenge:'x'}])assert.deepEqual(await x.executar(b),{status:400});
  assert.deepEqual(x.chamadas,[]);
});

test('fluxo isolado limita desafio antes da consulta e conta antes do fator',async t=>{
  const x=montar(t);
  x.deps.porDesafio={limit:async()=>({success:false})};
  assert.deepEqual(await x.executar(),{status:429}); assert.deepEqual(x.chamadas,[]);
  x.deps.porDesafio={limit:async()=>({success:true})};
  x.deps.porConta={limit:async()=>({success:false})};
  assert.deepEqual(await x.executar(),{status:429});
  assert(!x.chamadas.some(c=>c[1]==='admin_mfa'||c[0]==='rpc'));
});

test('fluxo isolado falha fechado por Redis indisponível ou resposta malformada',async t=>{
  const x=montar(t);
  for(const r of [null,{}, {success:'true'},{success:1}]){
    x.deps.porDesafio={limit:async()=>r};assert.deepEqual(await x.executar(),indisponivel);
  }
  x.deps.porDesafio={limit:async()=>({success:true})};
  x.deps.porConta={limit:async()=>{throw Error('Redis');}};
  assert.deepEqual(await x.executar(),indisponivel);
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado rejeita desafio ausente, consumido ou expirado',async t=>{
  const x=montar(t);
  x.respostas.d=ok(null);assert.deepEqual(await x.executar(),rejeitado);
  x.respostas.d=ok({...x.d,consumed_at:iso(10000)});assert.deepEqual(await x.executar(),rejeitado);
  x.respostas.d=ok({...x.d,expires_at:iso(agora)});assert.deepEqual(await x.executar(),rejeitado);
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado não aceita desafio incompleto, hash divergente ou resposta ambígua',async t=>{
  const x=montar(t);
  for(const r of [falha,null,{},ok({}),ok({...x.d,token_hash:'b'.repeat(64)}),ok({...x.d,expires_at:'x'}),ok({...x.d,admin_id:'x'})]){
    x.respostas.d=r;assert.deepEqual(await x.executar(),indisponivel);
  }
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado rejeita fator desativado, ausente ou ativação futura',async t=>{
  const x=montar(t);
  for(const r of [null,{...x.f,enabled_at:null},{...x.f,enabled_at:iso(agora+1)}]){
    x.respostas.f=ok(r);assert.deepEqual(await x.executar(),rejeitado);
  }
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado falha fechado em fator de outra conta, cifra adulterada ou erro do banco',async t=>{
  const x=montar(t);
  for(const r of [falha,ok({}), ok({...x.f,admin_id:outro}),ok({...x.f,secret_encrypted:'inválido'}),
    ok({...x.f,secret_encrypted:criptografarSegredo(secret,outro)})]){
    x.respostas.f=r;assert.deepEqual(await x.executar(),indisponivel);
  }
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado não chama RPC para código incorreto ou relógio inválido',async t=>{
  const x=montar(t);
  assert.deepEqual(await x.executar({...body,code:'000000'}),rejeitado);
  x.deps.relogio=()=>NaN;assert.deepEqual(await x.executar(),indisponivel);
  assert(!x.chamadas.some(c=>c[0]==='rpc'));
});

test('fluxo isolado rejeita replay ou expiração confirmada pela RPC',async t=>{
  const x=montar(t);x.respostas.rpc=ok(null);
  assert.deepEqual(await x.executar(),rejeitado);
  assert.equal(x.chamadas.filter(c=>c[0]==='rpc').length,1);
});

test('fluxo isolado não repete a RPC em falha ambígua nem aceita SID inválido',async t=>{
  const x=montar(t);
  for(const resposta of [falha, ok(true),ok({id:sid}),ok('x'),{data:sid},()=>{throw Error('timeout');}]){
    x.respostas.rpc=resposta;
    const antes=x.chamadas.filter(c=>c[0]==='rpc').length;
    assert.deepEqual(await x.executar(),indisponivel);
    assert.equal(x.chamadas.filter(c=>c[0]==='rpc').length,antes+1);
  }
});

test('fluxo isolado usa o retorno atômico: dois pedidos simulados, somente um sucesso',async t=>{
  const x=montar(t);let consumido=false;
  x.respostas.rpc=()=>{if(consumido)return ok(null);consumido=true;return ok(sid);};
  const a=await Promise.all([x.executar(),x.executar()]);
  assert.deepEqual(a.map(v=>v.status).sort(),[200,401]);
  assert.equal(a.filter(v=>v.sessao).length,1);
});

test('fluxo isolado verifica contrato HTTP com SDK Supabase e transporte sintético',async t=>{
  const x=montar(t);const http=[];
  x.deps.banco=createClient('https://teste.invalid','chave-sintetica',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async (url,init)=>{
      const u=new URL(url);http.push({path:u.pathname,params:Object.fromEntries(u.searchParams),method:init.method,body:init.body});
      const dados=u.pathname.endsWith('/admin_mfa_challenges')?[x.d]:u.pathname.endsWith('/admin_mfa')?[x.f]:sid;
      return new Response(JSON.stringify(dados),{status:200,headers:{'Content-Type':'application/json'}});
    }}
  });
  assert.deepEqual(await x.executar(),sucesso);
  assert.equal(http.length,3);
  assert.equal(http[0].params.token_hash,'eq.'+hash);
  assert.equal(http[1].params.admin_id,'eq.'+adminId);
  assert.equal(http[2].path,'/rest/v1/rpc/criar_sessao_totp');
  assert.equal(http[2].method,'POST');
  assert.deepEqual(JSON.parse(http[2].body),{p_hash:hash,p_admin:adminId,p_step:1});
});

test('SDK Supabase não repete POST da RPC após resposta 503 sintética',async t=>{
  const x=montar(t);let tentativas=0;
  x.deps.banco=createClient('https://teste.invalid','chave-sintetica',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async (url,init)=>{
      const path=new URL(url).pathname;
      if(path.endsWith('/rpc/criar_sessao_totp')){
        tentativas++;
        assert.equal(init.method,'POST');
        return new Response(JSON.stringify({message:'indisponível'}),{status:503,headers:{'Content-Type':'application/json'}});
      }
      const dados=path.endsWith('/admin_mfa_challenges')?[x.d]:[x.f];
      return new Response(JSON.stringify(dados),{status:200,headers:{'Content-Type':'application/json'}});
    }}
  });
  assert.deepEqual(await x.executar(),indisponivel);
  assert.equal(tentativas,1);
});
