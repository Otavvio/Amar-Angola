// Somente cluster descartável local, sem credenciais reais.
import pg from 'pg';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID, randomBytes} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const clients=[], db='amar_angola_teste_recuperacao';
const cfg={host:'127.0.0.1',port:55432,user:'aa_teste',database:'postgres',ssl:false,connectionTimeoutMillis:3000,statement_timeout:5000};
async function connect(database='postgres'){const c=new pg.Client({...cfg,database});await c.connect();clients.push(c);return c;}
const scalar=async(c,q,args=[])=>Object.values((await c.query(q,args)).rows[0])[0];
const hash=()=>randomBytes(32).toString('hex');
const sequence=['schema','sessao-inatividade','mfa-estrutura','mfa-desafios','mfa-consumo-passo','mfa-consumo-recuperacao','mfa-finalizar-totp','mfa-criar-sessao-totp','mfa-serializacao-sessoes-proposta','mfa-cadastro-proposta','mfa-recuperacao-proposta'];
try{
 const ctl=await connect();
 assert.equal(await scalar(ctl,"select current_setting('cluster_name')"),'amar_angola_isolado');
 assert.equal(await scalar(ctl,'select current_user'),'aa_teste');
 assert.equal(await scalar(ctl,'select count(*)::int from pg_database where datname=$1',[db]),0);
 await ctl.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;');
 await ctl.query('CREATE DATABASE '+db);
 const owner=await connect(db),a=await connect(db),b=await connect(db);
 for(const name of sequence)await owner.query(await readFile(new URL('../sql/'+name+'.sql',import.meta.url),'utf8'));
 await a.query('SET ROLE service_role');await b.query('SET ROLE service_role');
 const make=async()=>{const id=randomUUID();await owner.query("insert into public.admins(id,username,password_hash) values($1,$2,'SINTETICO')",[id,id]);await owner.query("insert into public.admin_mfa(admin_id,secret_encrypted,enabled_at) values($1,repeat('x',64),clock_timestamp())",[id]);return id;};
 const challenge=async id=>{const h=hash();await owner.query('insert into public.admin_mfa_challenges(token_hash,admin_id) values($1,$2)',[h,id]);return h;};
 const code=async id=>{const h=hash();await owner.query('insert into public.admin_mfa_recovery(admin_id,code_hash) values($1,$2)',[id,h]);return h;};
 const recover=(c,id,h,k)=>scalar(c,'select public.criar_sessao_recuperacao_mfa($1,$2,$3)',[h,id,k]);
 const unused=(id,k)=>scalar(owner,'select used_at is null from public.admin_mfa_recovery where admin_id=$1 and code_hash=$2',[id,k]);
 const active=id=>scalar(owner,'select count(*)::int from public.admin_sessions where admin_id=$1 and revoked_at is null',[id]);
 const id=await make(),other=await make(),k=await code(id),h=await challenge(id),otherH=await challenge(other),otherK=await code(other);
 for(const role of ['anon','authenticated'])assert.equal(await scalar(owner,"select has_function_privilege($1,'public.criar_sessao_recuperacao_mfa(text,uuid,text)','execute')",[role]),false);
 console.log('PASS: RPC exclusiva do backend');
 assert.equal(await recover(a,id,otherH,k),null);assert.equal(await recover(a,id,h,otherK),null);assert.equal(await recover(a,id,h,'x'),null);
 assert.equal(await unused(id,k),true);assert.equal(await unused(other,otherK),true);
 console.log('PASS: vínculo de conta, desafio e código');
 const expired=await challenge(id);await owner.query("update public.admin_mfa_challenges set created_at=clock_timestamp()-interval '6 minutes',expires_at=clock_timestamp()-interval '2 minutes' where token_hash=$1",[expired]);
 assert.equal(await recover(a,id,expired,k),null);assert.equal(await unused(id,k),true);
 console.log('PASS: desafio expirado não consome código');
 // Uma sessão anterior válida, criada pelo fluxo TOTP sintético.
 const oldH=await challenge(id);
 const oldSid=await scalar(a,'select public.criar_sessao_totp($1,$2,floor(extract(epoch from clock_timestamp())/30)::bigint)',[oldH,id]);assert(oldSid);
 await owner.query("create function public.falha_rec_teste() returns trigger language plpgsql as $$begin if NEW.acao='recuperar_mfa' then raise exception 'falha sintética'; end if; return NEW; end$$; create trigger falha_rec before insert on public.audit_logs for each row execute function public.falha_rec_teste()");
 await assert.rejects(recover(a,id,h,k));assert.equal(await unused(id,k),true);
 assert.equal(await scalar(owner,'select consumed_at is null from public.admin_mfa_challenges where token_hash=$1',[h]),true);
 assert.equal(await active(id),1);
 await owner.query('drop trigger falha_rec on public.audit_logs');
 console.log('PASS: rollback integral na falha de auditoria');
 const sid=await recover(a,id,h,k);assert(sid);assert.notEqual(sid,oldSid);
 assert.equal(await unused(id,k),false);assert.equal(await active(id),1);
 assert.equal(await scalar(owner,'select revoked_at is not null from public.admin_sessions where id=$1',[oldSid]),true);
 assert.equal(await scalar(owner,'select enabled_at is not null from public.admin_mfa where admin_id=$1',[id]),true);
 assert.equal(await scalar(owner,'select count(*)::int from public.admin_mfa_challenges where admin_id=$1',[id]),1);
 assert.equal(await scalar(owner,"select count(*)::int from public.audit_logs where acao='recuperar_mfa' and recurso_id=$1 and detalhes='{}'::jsonb",[sid]),1);
 assert.equal(await recover(a,id,h,k),null);const h2=await challenge(id);assert.equal(await recover(a,id,h2,k),null);
 console.log('PASS: recuperação única, sessão anterior revogada, fator mantido, auditoria sem segredos');
 const w=await make(),wk=await code(w),wh=await challenge(w),wh2=await challenge(w);
 const pidA=await scalar(a,'select pg_backend_pid()'),pidB=await scalar(b,'select pg_backend_pid()');
 await a.query('BEGIN');assert(await recover(a,w,wh,wk));const pending=recover(b,w,wh2,wk);
 let blocked=false;for(let i=0;i<60;i++){if(await scalar(owner,'select $1::int=ANY(pg_blocking_pids($2::int))',[pidA,pidB])){blocked=true;break;}await sleep(20);}
 assert.equal(blocked,true);await a.query('COMMIT');assert.equal(await pending,null);assert.equal(await active(w),1);
 console.log('PASS: corrida de recuperação observada, apenas uma sessão');
 const z=await make(),zk=await code(z),zh=await challenge(z);
 await owner.query('update public.admin_mfa set enabled_at=null where admin_id=$1',[z]);
 assert.equal(await recover(a,z,zh,zk),null);assert.equal(await unused(z,zk),true);
 console.log('PASS: fator desativado impede recuperação');
 console.log('7 grupos SQL aprovados, '+sequence.length+' DDL, zero serviços remotos');
}finally{for(const c of clients.reverse())await c.end().catch(()=>{});}
