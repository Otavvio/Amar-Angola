// Executar exclusivamente contra PostgreSQL descartável local.
import pg from 'pg';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const cfg={host:'127.0.0.1',port:55432,user:'aa_teste',database:'postgres',ssl:false,connectionTimeoutMillis:3000,statement_timeout:5000};
const clients=[];
async function connect(database='postgres'){const c=new pg.Client({...cfg,database});await c.connect();clients.push(c);return c;}
const scalar=async(c,q,args=[])=>Object.values((await c.query(q,args)).rows[0])[0];
const db='amar_angola_teste_cadastro';
const sequence=['schema','sessao-inatividade','mfa-estrutura','mfa-desafios','mfa-consumo-passo','mfa-consumo-recuperacao','mfa-finalizar-totp','mfa-criar-sessao-totp','mfa-serializacao-sessoes-proposta','mfa-cadastro-proposta'];
const hashes=Array.from({length:10},(_,i)=>createHash('sha256').update('SINTETICO-'+i).digest('hex'));
const hash='a'.repeat(64),hash2='b'.repeat(64),cifra='x'.repeat(64);
try{
 const ctl=await connect();
 assert.equal(await scalar(ctl,"select current_setting('cluster_name')"),'amar_angola_isolado');
 assert.equal(await scalar(ctl,'select current_user'),'aa_teste');
 assert.equal(await scalar(ctl,'select count(*)::int from pg_database where datname=$1',[db]),0);
 await ctl.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;');
 await ctl.query('CREATE DATABASE '+db);
 const owner=await connect(db), a=await connect(db), b=await connect(db);
 for(const name of sequence) await owner.query(await readFile(new URL('../sql/'+name+'.sql',import.meta.url),'utf8'));
 await a.query('SET ROLE service_role');await b.query('SET ROLE service_role');
 const make=async()=>{const id=randomUUID();await owner.query("insert into public.admins(id,username,password_hash) values($1,$2,'SINTETICO')",[id,id]);const sid=await scalar(owner,"insert into public.admin_sessions(admin_id,expires_at) values($1,clock_timestamp()+interval '1 hour') returning id",[id]);return {id,sid};};
 const start=(c,v,h=hash,ci=cifra)=>scalar(c,'select public.iniciar_cadastro_mfa($1,$2,$3,$4)',[v.id,v.sid,h,ci]);
 const confirm=async(c,v,h=hash,ci=cifra,rec=hashes,step=null)=>scalar(c,'select public.confirmar_cadastro_mfa($1,$2,$3,$4,coalesce($5::bigint,floor(extract(epoch from clock_timestamp())/30)::bigint),$6)',[v.id,v.sid,h,ci,step,rec]);
 const v=await make(),other=await make();
 for(const role of ['anon','authenticated']){
  assert.equal(await scalar(owner,"select has_function_privilege($1,'public.iniciar_cadastro_mfa(uuid,uuid,text,text)','execute')",[role]),false);
  assert.equal(await scalar(owner,"select has_function_privilege($1,'public.confirmar_cadastro_mfa(uuid,uuid,text,text,bigint,text[])','execute')",[role]),false);
  assert.equal(await scalar(owner,"select has_table_privilege($1,'public.admin_mfa_enrollment','select')",[role]),false);
 }
 console.log('PASS: privilégios restritos');
 assert.equal(await start(a,{id:v.id,sid:other.sid}),false);assert.equal(await start(a,v),true);
 assert.equal(await confirm(a,{id:v.id,sid:other.sid}),false);
 assert.equal(await confirm(a,v,hash2),false);assert.equal(await confirm(a,v,hash,'z'.repeat(64)),false);
 console.log('PASS: vínculo conta, sessão, token e cifra');
 assert.equal(await confirm(a,v,hash,cifra,hashes.slice(0,9)),false);
 assert.equal(await confirm(a,v,hash,cifra,Array(10).fill(hashes[0])),false);
 assert.equal(await confirm(a,v,hash,cifra,hashes,1),false);
 console.log('PASS: conjunto de recuperação e passo inválidos');
 await owner.query("update public.admin_mfa_enrollment set expires_at=clock_timestamp()-interval '1 second' where admin_id=$1",[v.id]);
 assert.equal(await confirm(a,v),false);assert.equal(await start(a,v,hash2),true);assert.equal(await confirm(a,v),false);
 console.log('PASS: expiração e substituição do cadastro');
 await owner.query("create function public.falha_cadastro_teste() returns trigger language plpgsql as $$begin if NEW.acao='ativar_mfa' then raise exception 'falha sintética'; end if; return NEW; end$$; create trigger falha_teste before insert on public.audit_logs for each row execute function public.falha_cadastro_teste()");
 await assert.rejects(confirm(a,v,hash2));
 assert.equal(await scalar(owner,'select count(*)::int from public.admin_mfa where admin_id=$1',[v.id]),0);
 assert.equal(await scalar(owner,'select revoked_at is null from public.admin_sessions where id=$1',[v.sid]),true);
 assert.equal(await scalar(owner,'select count(*)::int from public.admin_mfa_enrollment where admin_id=$1',[v.id]),1);
 await owner.query('drop trigger falha_teste on public.audit_logs');
 console.log('PASS: rollback completo após falha de auditoria');
 assert.equal(await confirm(a,v,hash2),true);
 assert.equal(await scalar(owner,'select enabled_at is not null from public.admin_mfa where admin_id=$1',[v.id]),true);
 assert.equal(await scalar(owner,'select count(*)::int from public.admin_mfa_recovery where admin_id=$1',[v.id]),10);
 assert.equal(await scalar(owner,'select revoked_at is not null from public.admin_sessions where id=$1',[v.sid]),true);
 assert.equal(await scalar(owner,'select count(*)::int from public.admin_mfa_enrollment where admin_id=$1',[v.id]),0);
 assert.equal(await confirm(a,v,hash2),false);assert.equal(await start(a,v),false);
 assert.equal(await scalar(owner,"select count(*)::int from public.audit_logs where acao='ativar_mfa' and admin_id=$1",[v.id]),1);
 console.log('PASS: ativação, recuperação, revogação e consumo único');
 const w=await make();assert.equal(await start(a,w,'c'.repeat(64)),true);
 const pidA=await scalar(a,'select pg_backend_pid()'),pidB=await scalar(b,'select pg_backend_pid()');
 await a.query('BEGIN');assert.equal(await confirm(a,w,'c'.repeat(64)),true);
 const pending=confirm(b,w,'c'.repeat(64));let blocked=false;
 for(let i=0;i<60;i++){if(await scalar(owner,'select $1::int=ANY(pg_blocking_pids($2::int))',[pidA,pidB])){blocked=true;break;} await sleep(20);}
 assert.equal(blocked,true);await a.query('COMMIT');assert.equal(await pending,false);
 console.log('PASS: confirmação duplicada concorrente (bloqueio observado)');
 const z=await make();assert.equal(await start(a,z,'d'.repeat(64)),true);
 await owner.query('update public.admin_sessions set revoked_at=clock_timestamp() where id=$1',[z.sid]);
 assert.equal(await confirm(a,z,'d'.repeat(64)),false);
 console.log('PASS: sessão revogada antes de confirmar');
 console.log('8 grupos aprovados, '+sequence.length+' DDL, nenhum serviço remoto');
}finally{for(const c of clients.reverse())await c.end().catch(()=>{});}
