// Ensaio nativo somente em cluster local descartável. Requer pg 8 e binários
// oficiais pg_dump/pg_restore 17 em PG_CLIENT_BIN. Não aponta para produção.
import pg from 'pg';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const cfg={host:'127.0.0.1',port:55432,user:'aa_teste',database:'postgres',ssl:false,connectionTimeoutMillis:3000};
const source='amar_angola_teste_dump_origem',dest='amar_angola_teste_dump_destino';
const clients=[];
const root=process.env.PG_CLIENT_BIN;
assert(root&&root.startsWith('/'),'PG_CLIENT_BIN absoluto obrigatório');
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')&&k!=='LD_LIBRARY_PATH'));
Object.assign(env,{PGCONNECT_TIMEOUT:'3',PGSSLMODE:'disable'});
const run=(bin,args)=>execFileSync(resolve(root,bin),args,{env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
for(const bin of ['pg_dump','pg_restore'])assert.match(run(bin,['--version']),/PostgreSQL\) 17\./);
const dir=await mkdtemp(join(tmpdir(),'amar-dump-sintetico-')),file=join(dir,'sintetico.dump');
const connArgs=db=>['--host=127.0.0.1','--port=55432','--username=aa_teste','--dbname='+db,'--no-password'];
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const manifestSql=await read('./manifesto-integridade-banco.sql'),auditSql=await read('./auditar-supabase.sql');
const scalar=async(c,q,args=[])=>Object.values((await c.query(q,args)).rows[0])[0];
const manifest=async c=>(await c.query(manifestSql)).find(v=>v.command==='SELECT').rows[0].manifesto;
async function connect(database='postgres'){const c=new pg.Client({...cfg,database});await c.connect();clients.push(c);return c;}
const seq=['schema','financeiro','cancelar-movimentacao','encerrar-apadrinhamento','encerramento-contribuicoes-canceladas','auditoria-financeira','galeria-autorizacoes','auditoria-galeria','auditoria-galeria-envio-exclusao','indices-auditoria','relatorios-semestrais','relatorios-idempotencia','relatorios-apadrinhamentos-mensais','sessao-inatividade','mfa-estrutura','mfa-desafios','mfa-consumo-passo','mfa-consumo-recuperacao','mfa-finalizar-totp','mfa-criar-sessao-totp','mfa-limpeza-desafios'];
try{
 const ctl=await connect();assert.equal(await scalar(ctl,"select current_setting('cluster_name')"),'amar_angola_isolado');assert.equal(await scalar(ctl,'select current_user'),'aa_teste');assert.equal(await scalar(ctl,'select inet_server_addr()::text'),'127.0.0.1/32');
 for(const db of [source,dest])assert.equal(await scalar(ctl,'select count(*)::int from pg_database where datname=$1',[db]),0);
 await ctl.query('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;');
 await ctl.query('CREATE DATABASE '+source);await ctl.query('CREATE DATABASE '+dest);
 const a=await connect(source),b=await connect(dest);
 for(const c of [a,b])await c.query("create schema storage;create table storage.buckets(id text primary key,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;insert into storage.buckets values('galeria',false,5242880,array['image/jpeg','image/png','image/webp']);");
 // Reproduzir a localização da extensão usada pelo Supabase.
 await a.query('CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;');
 const extensao=async c=>scalar(c,"select n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto'");
 assert.equal(await extensao(a),'extensions');
 for(const f of seq)await a.query(await read('../sql/'+f+'.sql'));
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',link='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 await a.query("insert into public.admins(id,username,password_hash) values($1,'SINTETICO','HASH-SINTETICO')",[id]);
 await a.query("insert into public.admin_sessions(admin_id,expires_at) values($1,clock_timestamp()+interval '1 hour')",[id]);
 await a.query("insert into public.apadrinhamentos(id,referencia,inicio,created_by) values($1,'SINTETICO','2025-01-01',$2)",[link,id]);
 await a.query("insert into public.movimentacoes(tipo,valor,data,descricao,created_by,apadrinhamento_id) values('apadrinhamento',20.01,'2025-02-02','SINTETICO',$1,$2),('doacao',100.29,'2025-02-01','SINTETICO',$1,null),('despesa',30.10,'2025-03-01','SINTETICO',$1,null)",[id,link]);
 await a.query("select public.consolidar_semestre(2025,1,'SINTETICO',$1)",[id]);
 await a.query("insert into public.gallery_items(url,storage_path,tipo) values('https://teste.invalid/foto','sintetico.webp','image')");
 await a.query("insert into public.admin_mfa(admin_id,secret_encrypted) values($1,repeat('x',64))",[id]);
 await a.query("insert into public.admin_mfa_recovery(admin_id,code_hash) values($1,repeat('a',64))",[id]);
 await a.query("insert into public.admin_mfa_challenges(token_hash,admin_id) values(repeat('b',64),$1)",[id]);
 const original=await manifest(a);assert(Object.values(original.tabelas).every(v=>BigInt(v.quantidade)>0n));assert.deepEqual(original.tabelas_nao_cobertas,[]);
 const auditOrig=(await a.query(auditSql)).rows;assert(!auditOrig.some(v=>['FALHA','AUSENTE'].includes(v.estado)));
 console.log('PASS: 21 DDL e 11 tabelas sintéticas não vazias; origem sem FALHA/AUSENTE na auditoria');
 // Sem mutações entre captura e dump, cluster isolado.
 run('pg_dump',[...connArgs(source),'--schema=public','--extension=pgcrypto','--format=custom','--file='+file]);
 const bytes=await readFile(file),sha=createHash('sha256').update(bytes).digest('hex');
 assert(bytes.length>0);const toc=run('pg_restore',['--list',file]);
 assert.match(toc,/TABLE DATA public movimentacoes/);assert.match(toc,/TABLE DATA public admin_mfa_recovery/);
 assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),sha);
 console.log('PASS: pg_dump custom, catálogo pg_restore e SHA-256 ('+bytes.length+' bytes sintéticos)');
 assert.equal(await scalar(b,"select count(*)::int from pg_tables where schemaname='public'"),0);
 const preparar=await read('./preparar-restauracao-isolada.sql');
 await assert.rejects(a.query(preparar));assert.equal(await scalar(a,'select count(*)::int from public.movimentacoes'),3);
 // Uma extensão preexistente pode mascarar incompatibilidade: recusar.
 await b.query('CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;');
 await assert.rejects(b.query(preparar),/pgcrypto já instalado/);
 assert.equal(await scalar(b,"select count(*)::int from pg_namespace where nspname='public'"),1);
 await b.query('DROP EXTENSION pgcrypto; DROP SCHEMA extensions RESTRICT;');
 await b.query(preparar);
 assert.equal(await scalar(b,"select count(*)::int from pg_namespace where nspname='extensions'"),1);
 run('pg_restore',[...connArgs(dest),'--exit-on-error','--single-transaction',file]);
 assert.equal(await extensao(b),'extensions');
 const restored=await manifest(b);assert.deepEqual(restored,original);
 console.log('PASS: pg_restore nativo, pgcrypto em extensions e 11/11 manifestos idênticos');
 const auditRest=(await b.query(auditSql)).rows;assert.deepEqual(auditRest,auditOrig);
 assert.equal(await scalar(b,"select count(*)::int from public.movimentacoes"),3);
 console.log('PASS: RLS, permissões, funções, auditoria e contagens iguais');
 // Somente depois da comparação, invalidar sessões/desafios restaurados.
 await b.query('begin; update public.admin_sessions set revoked_at=clock_timestamp() where revoked_at is null; delete from public.admin_mfa_challenges; commit;');
 assert.equal(await scalar(b,'select count(*)::int from public.admin_sessions where revoked_at is null'),0);
 assert.equal(await scalar(b,'select count(*)::int from public.admin_mfa_challenges'),0);
 assert.equal(await scalar(a,'select count(*)::int from public.admin_sessions where revoked_at is null'),1);
 console.log('PASS: revogação no destino sem alterar origem');
 console.log('5 grupos aprovados; dump/restauração nativos sintéticos; Storage real e backup real não incluídos.');
}finally{for(const c of clients.reverse())await c.end().catch(()=>{});await rm(dir,{recursive:true,force:true});}
