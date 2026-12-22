// Teste local POSIX com PowerShell 7 e binários PostgreSQL simulados.
// Não acessa rede, nem requer credenciais. PWSh pode apontar ao executável.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,writeFile,readdir,readFile,symlink,rm} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=dirname(fileURLToPath(import.meta.url));
const pwsh=process.env.PWSH||'pwsh';
const host='db.wkvdbtwswnvcakvuvvwg.supabase.co',confirmation='VOLUME-CRIPTOGRAFADO-E-MUTACOES-SUSPENSAS';
async function setup(t){
 const dir=await mkdtemp(join(tmpdir(),'amar-ps-teste-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const repo=join(dir,'repo'),scripts=join(repo,'scripts'),dest=join(dir,'backup'),bin=join(dir,'bin'),log=join(dir,'invocacoes');
 await mkdir(scripts,{recursive:true});for(const d of [dest,bin,join(dir,'OneDrive'),join(dir,'outro-git'),join(dir,'outro-git','.git')])await mkdir(d);
 for(const f of ['backup-banco.ps1','validar-backup.ps1'])await copyFile(join(root,f),join(scripts,f));
 await writeFile(join(bin,'pg_dump'),`#!/bin/sh
set -eu
printf '%s\\n' "$PGSSLMODE" "$@" > "$STUB_LOG"
for a in "$@"; do case "$a" in --file=*) out=\${a#--file=};; esac; done
printf 'DUMP-SINTETICO' > "$out"
[ "\${STUB_FAIL_DUMP:-0}" != 1 ]
`,{mode:0o700});
 await writeFile(join(bin,'pg_restore'),`#!/bin/sh
set -eu
[ "$1" = --list ]
[ -f "$2" ]
if [ "\${STUB_BAD_CATALOG:-0}" = 1 ]; then printf 'catálogo incompleto\\n'; else printf '1; 3079 12345 EXTENSION - pgcrypto \\n'; fi
`,{mode:0o700});
 await symlink(dest,join(dir,'link'));
 const env={...Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG'))),PATH:bin+':'+process.env.PATH,STUB_LOG:log};
 const run=(opts={},extra={})=>spawnSync(pwsh,['-NoProfile','-NonInteractive','-File',join(scripts,'backup-banco.ps1'),'-DbHost',opts.host??host,'-DbUser',opts.user??'postgres','-Porta',String(opts.port??5432),'-Destino',opts.dest??dest,'-Confirmacao',opts.confirm??confirmation],{env:{...env,...extra},encoding:'utf8',timeout:15000});
 const fail=(r,rx)=>{assert.ifError(r.error);assert.notEqual(r.status,0);assert.match(r.stdout+'\n'+r.stderr,rx)};
 return {dir,repo,scripts,dest,log,env,run,fail};
}
test('backup direto: TLS verify-full, catálogo, checksum e nenhum parcial',async t=>{
 const s=await setup(t);const r=s.run();assert.ifError(r.error);assert.equal(r.status,0,r.stderr);
 const f=await readdir(s.dest);assert.equal(f.length,2);const dump=f.find(x=>x.endsWith('.dump'));assert.ok(dump);
 const all=await readFile(join(s.dest,dump));const digest=createHash('sha256').update(all).digest('hex');
 assert.match(await readFile(join(s.dest,dump+'.sha256'),'utf8'),new RegExp('^'+digest+'  '+dump.replaceAll('.','\\.')+'\\s*$','i'));
 const args=(await readFile(s.log,'utf8')).split('\n');assert.equal(args[0],'verify-full');for(const a of ['--host='+host,'--port=5432','--dbname=postgres','--schema=public','--extension=pgcrypto','--password'])assert.ok(args.includes(a),a);
 const validation=spawnSync(pwsh,['-NoProfile','-NonInteractive','-File',join(s.scripts,'validar-backup.ps1'),'-Arquivo',join(s.dest,dump)],{env:s.env,encoding:'utf8'});assert.equal(validation.status,0,validation.stderr);
 await writeFile(join(s.dest,dump),'ALTERADO');const bad=spawnSync(pwsh,['-NoProfile','-NonInteractive','-File',join(s.scripts,'validar-backup.ps1'),'-Arquivo',join(s.dest,dump)],{env:s.env,encoding:'utf8'});s.fail(bad,/Checksum divergente/);
});
test('pooler sessão: apenas referência do projeto e porta 5432',async t=>{
 const s=await setup(t),pool='aws-0-us-west-2.pooler.supabase.com',user='postgres.wkvdbtwswnvcakvuvvwg';
 const r=s.run({host:pool,user});assert.equal(r.status,0,r.stderr);
 s.fail(s.run({host:pool,user:'postgres.outro'}),/deve identificar o projeto/);s.fail(s.run({host:pool,user,port:6543}),/Host ou porta/);
});
test('destino de conexão e variáveis de redirecionamento recusados antes do dump',async t=>{
 const s=await setup(t);s.fail(s.run({host:'db.outro.supabase.co'}),/Host ou porta/);
 for(const k of ['PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGPASSWORD','PGPASSFILE','PGOPTIONS'])s.fail(s.run({}, {[k]:'SINTETICO'}),new RegExp('Remova '+k));
 assert.deepEqual(await readdir(s.dest),[]);await assert.rejects(readFile(s.log),{code:'ENOENT'});
});
test('confirmação e destinos inseguros recusados antes do dump',async t=>{
 const s=await setup(t);s.fail(s.run({confirm:'NÃO'}),/Confirme volume/);
 for(const dest of [s.repo,join(s.repo,'scripts'),join(s.dir,'OneDrive'),join(s.dir,'outro-git'),join(s.dir,'link')])s.fail(s.run({dest}),/Destino inadequado/);
 assert.deepEqual(await readdir(s.dest),[]);await assert.rejects(readFile(s.log),{code:'ENOENT'});
});
test('falha de dump ou catálogo sem extensão remove parciais',async t=>{
 const s=await setup(t);s.fail(s.run({}, {STUB_FAIL_DUMP:'1'}),/Falha na exportacao/);assert.deepEqual(await readdir(s.dest),[]);
 s.fail(s.run({}, {STUB_BAD_CATALOG:'1'}),/Catalogo invalido/);assert.deepEqual(await readdir(s.dest),[]);
});
