// Banco e credenciais exclusivamente sintéticos. Execute em cluster descartável.
import pg from 'pg';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
const db = 'amar_angola_teste_concorrencia';
const config = {host:'127.0.0.1',port:55432,user:'aa_teste',database:'postgres',ssl:false,connectionTimeoutMillis:3000,statement_timeout:5000,password:'sintetico-local'};
const clients=[];
async function connect(database='postgres') { const c=new pg.Client({...config,database}); await c.connect(); clients.push(c); return c; }
const scalar=async (c,sql,args=[])=>Object.values((await c.query(sql,args)).rows[0])[0];
const sequence=['schema','financeiro','cancelar-movimentacao','encerrar-apadrinhamento','encerramento-contribuicoes-canceladas','auditoria-financeira','galeria-autorizacoes','auditoria-galeria','auditoria-galeria-envio-exclusao','indices-auditoria','relatorios-semestrais','relatorios-idempotencia','relatorios-apadrinhamentos-mensais','sessao-inatividade','mfa-estrutura','mfa-desafios','mfa-consumo-passo','mfa-consumo-recuperacao','mfa-finalizar-totp','mfa-criar-sessao-totp','mfa-limpeza-desafios','mfa-serializacao-sessoes-proposta'];
let n=0;
try {
 const control=await connect();
 assert.equal(await scalar(control,"select current_setting('cluster_name')"),'amar_angola_isolado');
 assert.equal(await scalar(control,'select current_user'),'aa_teste');
 assert.equal(await scalar(control,'select inet_server_addr()::text'),'127.0.0.1/32');
 assert.equal(await scalar(control,'select count(*)::int from pg_database where datname=$1',[db]),0,'banco deve ser novo');
 await control.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;');
 await control.query('CREATE DATABASE '+db);
 const setup=await connect(db), a=await connect(db), b=await connect(db);
 await setup.query("CREATE SCHEMA storage; CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean, file_size_limit bigint, allowed_mime_types text[]); CREATE TABLE storage.objects(bucket_id text,name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; INSERT INTO storage.buckets VALUES('galeria',false,5242880,ARRAY['image/jpeg','image/png','image/webp']);");
 for(const name of sequence) await setup.query(await readFile(new URL('../sql/'+name+'.sql',import.meta.url),'utf8'));
 console.log('DDL aplicado:',sequence.length);
 const notices=[]; setup.on('notice',m=>notices.push(m.message));
 await setup.query(await readFile(new URL('./testes-postgres-isolado.sql',import.meta.url),'utf8'));
 assert.equal(notices.filter(m=>m.startsWith('PASS:')).length,14);
 assert.equal(await scalar(setup,'select count(*)::int from public.admins'),0);
 console.log('14 grupos SQL de regressão aprovados');
 await a.query('SET ROLE service_role'); await b.query('SET ROLE service_role');
 const pidA=await scalar(a,'select pg_backend_pid()'), pidB=await scalar(b,'select pg_backend_pid()'); assert.notEqual(pidA,pidB);
 // Mantém a primeira transação aberta e confirma a espera real pelo lock da segunda.
 async function race(name, first, second, expectedA, expectedB, errorCode=null){
  await a.query('BEGIN');
  let pending;
  try {
   const one=await first(a); assert.equal(one,expectedA);
   pending=second(b).then(value=>({value}),e=>({code:e.code}));
   let blocked=false;
   for(let i=0;i<60;i++){ if(await scalar(setup,'select $1::int = ANY(pg_blocking_pids($2::int))',[pidA,pidB])){blocked=true;break;} await sleep(20); }
   assert.equal(blocked,true,'segundo backend não aguardou bloqueio');
   await a.query('COMMIT');
   const result=await pending;
   if(errorCode) assert.equal(result.code,errorCode); else assert.deepEqual(result,{value:expectedB});
   console.log('PASS concorrência:',name,'(bloqueio observado)'); n++;
  } finally {await a.query('ROLLBACK').catch(()=>{}); if(pending) await pending;}
 }
 const admin=randomUUID(); await setup.query("insert into public.admins(id,username,password_hash) values($1,'SINTETICO','SINTETICO')",[admin]);
 const m=randomUUID(); await setup.query("insert into public.movimentacoes(id,tipo,valor,data,descricao,created_by) values($1,'doacao',100,'2025-01-01','SINTETICO',$2)",[m,admin]);
 const cancel=c=>scalar(c,"select public.cancelar_movimentacao($1,'SINTETICO',$2)",[m,admin]);
 await race('cancelamento duplicado',cancel,cancel,true,false);
 assert.equal(await scalar(setup,"select count(*)::int from public.audit_logs where acao='cancelar' and recurso_id=$1",[m]),1);
 const makeLink=async()=>{const v=randomUUID();await setup.query("insert into public.apadrinhamentos(id,referencia,inicio,created_by) values($1,'SINTETICO','2025-01-01',$2)",[v,admin]);return v;};
 const contribution=(c,v)=>scalar(c,"insert into public.movimentacoes(tipo,valor,data,descricao,created_by,apadrinhamento_id) values('apadrinhamento',10,'2025-03-01','SINTETICO',$1,$2) returning true",[admin,v]);
 const close=(c,v)=>scalar(c,"select public.encerrar_apadrinhamento($1,'2025-02-01','SINTETICO',$2)",[v,admin]);
 const v1=await makeLink(); await race('encerramento antes da contribuição futura',c=>close(c,v1),c=>contribution(c,v1),true,null,'23514');
 const v2=await makeLink(); await race('contribuição futura antes do encerramento',c=>contribution(c,v2),c=>close(c,v2),true,false);
 const report=(c,id)=>scalar(c,"select public.consolidar_semestre(2025,1,'SINTETICO',$1,$2)",[admin,id]);
 const r1=randomUUID(); await race('relatório com identificador idêntico',c=>report(c,r1),c=>report(c,r1),r1,r1);
 const r2=randomUUID(),r3=randomUUID(); await race('relatórios do mesmo semestre com IDs distintos',c=>report(c,r2),c=>report(c,r3),r2,r3);
 assert.deepEqual((await setup.query('select versao from public.relatorios_semestrais order by versao')).rows.map(r=>r.versao),[1,2,3]);
 assert.equal(await scalar(setup,"select count(*)::int from public.audit_logs where acao='consolidar'"),3);
 const addMfa=async()=>{const id=randomUUID();await setup.query("insert into public.admins(id,username,password_hash) values($1,$2,'SINTETICO')",[id,'SINTETICO-'+id]);await setup.query("insert into public.admin_mfa(admin_id,secret_encrypted,enabled_at) values($1,repeat('x',64),clock_timestamp())",[id]); return id;};
 const a1=await addMfa(),a2=await addMfa(); const h1='a'.repeat(64),h2='b'.repeat(64),h3='c'.repeat(64),h4='d'.repeat(64);
 for(const [h,id] of [[h1,a1],[h2,a2],[h3,a2]]) await setup.query('insert into public.admin_mfa_challenges(token_hash,admin_id) values($1,$2)',[h,id]);
 const step=()=>scalar(setup,'select floor(extract(epoch from clock_timestamp())/30)::bigint');
 const callMfa=(c,h,id,s)=>scalar(c,'select public.criar_sessao_totp($1,$2,$3) is not null',[h,id,s]);
 let s=await step(); await race('MFA mesmo desafio',c=>callMfa(c,h1,a1,s),c=>callMfa(c,h1,a1,s),true,false);
 s=await step(); await race('MFA desafios diferentes com mesmo passo',c=>callMfa(c,h2,a2,s),c=>callMfa(c,h3,a2,s),true,false);
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id in ($1,$2)',[a1,a2]),2);
 await setup.query('insert into public.admin_mfa_recovery(admin_id,code_hash) values($1,$2)',[a2,h4]);
 const recovery=c=>scalar(c,'select public.consumir_codigo_mfa($1,$2)',[a2,h4]);
 await race('código MFA de recuperação de uso único',recovery,recovery,true,false);

 // Revogacao simultanea com uma verificacao de sessao em andamento.
 const sid=await scalar(setup,"insert into public.admin_sessions(admin_id,expires_at) values($1,clock_timestamp()+interval '1 hour') returning id",[admin]);
 await race('revogação antes da validação simultânea',c=>scalar(c,'update public.admin_sessions set revoked_at=clock_timestamp() where id=$1 returning true',[sid]),c=>scalar(c,'select public.validar_sessao_ativa($1,$2)',[sid,admin]),true,false);
 // Expiração durante espera de lock: não consumir passo/desafio nem emitir sessão.
 const expAdmin=await addMfa(),expHash='e'.repeat(64);
 await setup.query("insert into public.admin_mfa_challenges(token_hash,admin_id,created_at,expires_at) values($1,$2,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '2 seconds')",[expHash,expAdmin]);
 const expStep=await step();
 await a.query('BEGIN');
 let pendingExpiry;
 try{
  await scalar(a,'select true from public.admin_mfa_challenges where token_hash=$1 for update',[expHash]);
  pendingExpiry=callMfa(b,expHash,expAdmin,expStep).then(value=>({value}),e=>({code:e.code}));
  let blocked=false;
  for(let i=0;i<60;i++){if(await scalar(setup,'select $1::int=ANY(pg_blocking_pids($2::int))',[pidA,pidB])){blocked=true;break;} await sleep(20);}
  assert.equal(blocked,true,'espera pelo desafio não observada');
  let expired=false;
  for(let i=0;i<100;i++){if(await scalar(setup,'select expires_at<=clock_timestamp() from public.admin_mfa_challenges where token_hash=$1',[expHash])){expired=true;break;} await sleep(25);}
  assert.equal(expired,true,'desafio não expirou');
  await a.query('COMMIT');
  const result=await pendingExpiry;
  assert.ok(result.value===false||result.code==='P0001','expiração precisa impedir sessão');
  assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1',[expAdmin]),0);
  assert.equal(await scalar(setup,'select last_used_step from public.admin_mfa where admin_id=$1',[expAdmin]),null);
  assert.equal(await scalar(setup,'select consumed_at from public.admin_mfa_challenges where token_hash=$1',[expHash]),null);
  console.log('PASS concorrência: expiração do desafio durante espera (bloqueio observado, sem consumo)'); n++;
 }finally{await a.query('ROLLBACK').catch(()=>{});if(pendingExpiry)await pendingExpiry;}

 // Proposta de serialização: login antigo versus ativação, em ambas as ordens.
 const addDisabled=async()=>{const id=randomUUID();await setup.query("insert into public.admins(id,username,password_hash) values($1,$2,'SINTETICO')",[id,'SINTETICO-'+id]);await setup.query("insert into public.admin_mfa(admin_id,secret_encrypted) values($1,repeat('x',64))",[id]);return id;};
 const activation=(c,id)=>scalar(c,'update public.admin_mfa set enabled_at=clock_timestamp() where admin_id=$1 returning true',[id]);
 const oldLogin=(c,id)=>scalar(c,"insert into public.admin_sessions(admin_id,expires_at) values($1,clock_timestamp()+interval '8 hours') returning true",[id]);
 const old1=await addDisabled();
 await race('ativação antes do login convencional antigo',c=>activation(c,old1),c=>oldLogin(c,old1),true,null,'23514');
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1',[old1]),0);
 const old2=await addDisabled();
 await race('login convencional antigo antes da ativação',c=>oldLogin(c,old2),c=>activation(c,old2),true,true);
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1 and revoked_at is null',[old2]),0);
 // A ausência de registro MFA também não abre uma janela ao INSERT de fator ativo.
 const old3=randomUUID();
 await setup.query("insert into public.admins(id,username,password_hash) values($1,$2,'SINTETICO')",[old3,'SINTETICO-'+old3]);
 await race('criação do fator ativo antes do login antigo',c=>scalar(c,"insert into public.admin_mfa(admin_id,secret_encrypted,enabled_at) values($1,repeat('x',64),clock_timestamp()) returning true",[old3]),c=>oldLogin(c,old3),true,null,'23514');
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1',[old3]),0);
 // Sessão de MFA já emitida deve ser revogada na alteração do fator.
 const active=await addMfa(), hh='f'.repeat(64);
 await setup.query('insert into public.admin_mfa_challenges(token_hash,admin_id) values($1,$2)',[hh,active]);
 assert.equal(await callMfa(a,hh,active,await step()),true);
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1 and mfa_challenge_hash=$2 and revoked_at is null',[active,hh]),1);
 await setup.query("update public.admin_mfa set secret_encrypted=repeat('y',64) where admin_id=$1",[active]);
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where admin_id=$1 and revoked_at is null',[active]),0);
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_mfa_challenges where admin_id=$1',[active]),0);
 console.log('PASS proposta: mudança de segredo revoga sessão e desafios');

 // Vínculo de conta, consumo e unicidade da sessão vinculada ao desafio.
 const proof=await addMfa(), other=await addMfa(), ph='1'.repeat(64);
 await setup.query('insert into public.admin_mfa_challenges(token_hash,admin_id) values($1,$2)',[ph,proof]);
 const proofInsert=(c,id,hash)=>c.query("insert into public.admin_sessions(admin_id,expires_at,mfa_challenge_hash) values($1,clock_timestamp()+interval '8 hours',$2)",[id,hash]);
 await assert.rejects(()=>proofInsert(a,proof,ph),e=>e.code==='23514');
 assert.equal(await callMfa(a,ph,proof,await step()),true);
 await assert.rejects(()=>proofInsert(a,proof,ph),e=>e.code==='23505');
 await assert.rejects(()=>proofInsert(a,other,ph),e=>e.code==='23514');
 await assert.rejects(()=>proofInsert(a,admin,ph),e=>e.code==='23514');
 assert.equal(await scalar(setup,'select count(*)::int from public.admin_sessions where mfa_challenge_hash=$1',[ph]),1);
 console.log('PASS proposta: desafio não consumido, de outra conta, repetido ou sem fator ativo bloqueado');
 await a.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{await assert.rejects(()=>oldLogin(a,admin),e=>e.code==='25001');}
 finally{await a.query('ROLLBACK');}
 console.log('PASS proposta: isolamento não homologado rejeitado');
 console.log('TOTAL concorrência:',n,'aprovados');
} finally {for(const c of clients.reverse()) await c.end().catch(()=>{});}
