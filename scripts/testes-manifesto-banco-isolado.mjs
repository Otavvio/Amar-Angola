// PostgreSQL descartável de laboratório; sem conexão remota.
import pg from 'pg';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const cfg={host:'127.0.0.1',port:55432,user:'aa_teste',database:'postgres',ssl:false,connectionTimeoutMillis:3000};
const clients=[];
async function connect(database='postgres'){const c=new pg.Client({...cfg,database});await c.connect();clients.push(c);return c;}
const seq=['schema','financeiro','cancelar-movimentacao','relatorios-semestrais','galeria-autorizacoes','sessao-inatividade','mfa-estrutura','mfa-desafios'];
const sql=await readFile(new URL('./manifesto-integridade-banco.sql',import.meta.url),'utf8');
async function manifest(c){const r=await c.query(sql);return r.find(x=>x.command==='SELECT').rows[0].manifesto;}
try{
 const ctl=await connect();assert.equal((await ctl.query("select current_setting('cluster_name') as v")).rows[0].v,'amar_angola_isolado');
 assert.equal((await ctl.query('select current_user as v')).rows[0].v,'aa_teste');
 await ctl.query('create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;');
 await ctl.query('create database amar_angola_teste_manifesto');
 const c=await connect('amar_angola_teste_manifesto');
 for(const f of seq)await c.query(await readFile(new URL('../sql/'+f+'.sql',import.meta.url),'utf8'));
 const empty=await manifest(c);assert.equal(Object.keys(empty.tabelas).length,11);assert.deepEqual(empty.tabelas_nao_cobertas,[]);
 assert.equal(empty.tabelas.admins.quantidade,'0');assert.match(empty.tabelas.admins.sha256,/^[0-9a-f]{64}$/);
 console.log('PASS: inventário e tabelas vazias');
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',m='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 await c.query("insert into public.admins(id,username,password_hash) values($1,'SINTETICO','HASH-SINTETICO')",[id]);
 await c.query("insert into public.movimentacoes(id,tipo,valor,data,descricao,created_by) values($1,'doacao',123.45,'2026-01-01','DESCRICAO-SINTETICA',$2)",[m,id]);
 const original=await manifest(c);assert.equal(original.tabelas.movimentacoes.quantidade,'1');assert.notEqual(original.tabelas.admins.sha256,empty.tabelas.admins.sha256);
 assert(!JSON.stringify(original).includes('SINTETICO'));assert(!JSON.stringify(original).includes(id));assert(!JSON.stringify(original).includes('123.45'));
 console.log('PASS: nenhum dado em claro no manifesto');
 await c.query("set time zone 'America/Sao_Paulo'");assert.deepEqual(await manifest(c),original);
 await c.query("set time zone 'Asia/Tokyo'");assert.deepEqual(await manifest(c),original);
 console.log('PASS: igualdade com fuso horário distinto');
 await c.query("update public.movimentacoes set valor=123.46 where id=$1",[m]);
 const changed=await manifest(c);assert.equal(changed.tabelas.movimentacoes.quantidade,original.tabelas.movimentacoes.quantidade);
 assert.notEqual(changed.tabelas.movimentacoes.sha256,original.tabelas.movimentacoes.sha256);
 assert.deepEqual(changed.tabelas.admins,original.tabelas.admins);
 console.log('PASS: alteração de centavo detectada sem mudança de contagem');
 await c.query("update public.movimentacoes set valor=123.45 where id=$1",[m]);assert.deepEqual(await manifest(c),original);
 await c.query('create table public.tabela_nova_sintetica(id integer)');assert.deepEqual((await manifest(c)).tabelas_nao_cobertas,['tabela_nova_sintetica']);
 console.log('PASS: tabela não coberta sinalizada');
 console.log('5 grupos de testes PostgreSQL aprovados; não é pg_dump nem restauração real.');
}finally{for(const c of clients.reverse())await c.end().catch(()=>{});}
