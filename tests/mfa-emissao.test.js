import {test} from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {parse} from 'cookie';
import {criptografarSegredo} from '../lib/mfa-crypto.js';
import {hashDesafio} from '../lib/mfa-challenge.js';
import {prepararRespostaMfaIsolada} from '../lib/mfa-emissao-isolada.js';

// Importação do assinador real com cliente Supabase sintético, sem chamadas.
const vars={SUPABASE_URL:'https://teste.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-key'};
const old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));
Object.assign(process.env,vars);
const {criarCookieSessao}=await import('../lib/auth.js');
for(const [k,v] of Object.entries(old)) {if(v===undefined)delete process.env[k];else process.env[k]=v;}

const adminId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const challenge='a'.repeat(64),hash=hashDesafio(challenge);
const origem='https://teste.invalid';
const key='synthetic-session-key-for-tests-only-12345';
const ok=data=>({data,error:null});
const erro={data:null,error:{message:'sintético'}};
const iso=n=>new Date(n).toISOString();

function montar(t){
  const env={NODE_ENV:'production',SESSION_SECRET:key,MFA_ENCRYPTION_KEY:'ab'.repeat(32)};
  const prev=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  Object.assign(process.env,env);
  t.after(()=>{for(const [k,v] of Object.entries(prev)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
  const calls=[],eventos=[];
  const r={
    admin_mfa_challenges:ok({token_hash:hash,admin_id:adminId,expires_at:iso(120000),consumed_at:null}),
    admin_mfa:ok({admin_id:adminId,enabled_at:iso(1000),secret_encrypted:criptografarSegredo(secret,adminId)}),
    criar_sessao_totp:ok(sid),admins:ok({id:adminId,username:'admin-sintetico'}),
    audit_logs:ok(null),validar_sessao_ativa:ok(true),admin_sessions:ok(null)
  };
  function value(k){if(r[k] instanceof Error)throw r[k];return r[k];}
  const banco={
    from(table){calls.push(['from',table]);return {
      select(cols){calls.push(['select',cols]);return this;},
      eq(k,v){calls.push(['eq',k,v]);return this;},
      async maybeSingle(){return value(table);},
      async insert(v){calls.push(['insert',table,v]);return value(table);},
      update(v){calls.push(['update',table,v]);return this;},
      async is(k,v){calls.push(['is',k,v]);return value(table);}
    };},
    async rpc(name,args){calls.push(['rpc',name,args]);return value(name);}
  };
  const lim=name=>({async limit(v){calls.push(['limit',name,v]);return {success:true};}});
  const req={method:'POST',headers:{origin:origem,'sec-fetch-site':'same-origin','x-forwarded-for':'198.51.100.9'},body:{challenge,code:'287082',username:'forjado'}};
  const deps={banco,porIp:lim('ip'),porDesafio:lim('desafio'),porConta:lim('conta'),origemPermitida:origem,ipConfiavel:'192.0.2.1',
    assinarCookie:payload=>{calls.push(['sign',payload]);return criarCookieSessao(payload);},
    relogio:()=>59000,notificar:evento=>eventos.push(evento)};
  return {r,calls,eventos,req,deps,run:()=>prepararRespostaMfaIsolada(req,deps)};
}
function falhou(r,status){assert.equal(r.status,status);assert.deepEqual(Object.keys(r.headers),['Cache-Control']);assert.equal(r.headers['Cache-Control'],'no-store');assert.deepEqual(Object.keys(r.body),['erro']);}
const rpc=(x,name)=>x.calls.filter(c=>c[0]==='rpc'&&c[1]===name);
const revogou=x=>x.calls.some(c=>c[0]==='update'&&c[1]==='admin_sessions');

test('emissão isolada assina JWT real após transação, audita sem segredos e responde cookie seguro',async t=>{
  const x=montar(t);const r=await x.run();
  assert.equal(r.status,200);assert.deepEqual(r.body,{ok:true});assert.equal(r.headers['Cache-Control'],'no-store');
  const cookie=r.headers['Set-Cookie'];
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/','Max-Age=28800'])assert(cookie.includes(flag));
  const payload=jwt.verify(parse(cookie).admin_session,key,{algorithms:['HS256']});
  assert.equal(payload.adminId,adminId);assert.equal(payload.sid,sid);assert.equal(payload.username,'admin-sintetico');
  assert.equal(payload.exp-payload.iat,28800);
  assert.deepEqual(Object.keys(payload).sort(),['adminId','exp','iat','sid','username']);
  const audit=x.calls.find(c=>c[0]==='insert');
  assert.deepEqual(audit,['insert','audit_logs',{admin_id:adminId,acao:'login_mfa',recurso:'sessao',recurso_id:sid,detalhes:{}}]);
  assert(x.calls.indexOf(rpc(x,'criar_sessao_totp')[0])<x.calls.findIndex(c=>c[0]==='sign'));
  assert(x.calls.indexOf(audit)<x.calls.indexOf(rpc(x,'validar_sessao_ativa')[0]));
  assert.deepEqual(x.calls[0],['limit','ip','192.0.2.1']);
  assert(!revogou(x));
});

test('emissão bloqueia método, origem forjada, ausente ou cross-site antes de I/O',async t=>{
  const x=montar(t);x.req.method='GET';falhou(await x.run(),405);x.req.method='POST';
  for(const origin of [undefined,'https://outro.invalid',origem+'/']){x.req.headers.origin=origin;falhou(await x.run(),403);}
  x.req.headers.origin=origem;x.req.headers['sec-fetch-site']='cross-site';falhou(await x.run(),403);
  assert.deepEqual(x.calls,[]);
});

test('emissão bloqueia configuração inválida antes de consumir desafio',async t=>{
  const x=montar(t);x.deps.origemPermitida='http://teste.invalid';falhou(await x.run(),503);
  x.deps.origemPermitida=origem;x.deps.ipConfiavel='x';falhou(await x.run(),503);
  x.deps.ipConfiavel='192.0.2.1';process.env.SESSION_SECRET='fraco';falhou(await x.run(),503);
  assert.deepEqual(x.calls,[]);
});

test('emissão rejeita limite IP negativo, malformado ou indisponível',async t=>{
  const x=montar(t);
  for(const v of [{success:false},{success:'true'},null]){x.deps.porIp={limit:async()=>v};falhou(await x.run(),v?.success===false?429:503);}
  x.deps.porIp={limit:async()=>{throw Error('Redis');}};falhou(await x.run(),503);assert.deepEqual(x.calls,[]);
});

test('emissão não assina nem revoga sem sessão confirmada',async t=>{
  const x=montar(t);x.r.criar_sessao_totp=ok(null);falhou(await x.run(),401);
  x.r.criar_sessao_totp=erro;falhou(await x.run(),503);
  assert(!x.calls.some(c=>c[0]==='sign'||c[0]==='insert'));assert(!revogou(x));
});

test('emissão revoga SID e conta específicos se leitura do administrador falhar',async t=>{
  const x=montar(t);x.r.admins=ok({id:'outra',username:'teste'});falhou(await x.run(),503);
  assert(revogou(x));const i=x.calls.findIndex(c=>c[0]==='update');
  assert.deepEqual(x.calls.slice(i+1,i+4),[['eq','id',sid],['eq','admin_id',adminId],['is','revoked_at',null]]);
  assert(!x.calls.some(c=>c[0]==='sign'));
});

test('emissão não entrega cookie após erro de assinatura ou cookie sem flags',async t=>{
  const x=montar(t);
  for(const fn of [()=>{throw Error('assinatura');},()=> 'admin_session=bad',()=> 'admin_session=x; HttpOnly; Secure; SameSite=Strict\r\nX: y']){
    x.deps.assinarCookie=fn;falhou(await x.run(),503);
  }
  assert.equal(x.calls.filter(c=>c[0]==='update').length,3);
});

test('emissão revoga sessão e não devolve cookie se auditoria falhar',async t=>{
  const x=montar(t);x.r.audit_logs=erro;falhou(await x.run(),503);
  assert(revogou(x));assert.equal(rpc(x,'validar_sessao_ativa').length,0);
});

test('emissão rejeita sessão revogada entre commit e resposta',async t=>{
  const x=montar(t);x.r.validar_sessao_ativa=ok(false);falhou(await x.run(),401);assert(revogou(x));
});

test('emissão falha fechada em resposta de sessão ambígua ou erro',async t=>{
  const x=montar(t);
  for(const v of [ok(null),ok('true'),erro,new Error('DB')]){x.r.validar_sessao_ativa=v;falhou(await x.run(),503);}
  assert.equal(x.calls.filter(c=>c[0]==='update').length,4);
});

test('emissão não confirma revogação quando compensação falha e registra somente evento fixo',async t=>{
  const x=montar(t);x.r.audit_logs=erro;x.r.admin_sessions=new Error('token-secreto');
  falhou(await x.run(),503);assert.deepEqual(x.eventos,['mfa_revogacao_compensatoria_indisponivel']);
});
