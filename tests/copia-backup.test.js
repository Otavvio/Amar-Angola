import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readdir,readFile,rm,realpath,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {hash} from '../scripts/backup-galeria-integridade.mjs';
import {copiarBackupIndependente as copiar} from '../scripts/copiar-backup-independente.mjs';

const dump='amar-angola-20261230T195636869Z-ce8ab986ed5a4c4196d74c4e6ad55943.dump',galeria='galeria-2026-12-30T20-03-03-028Z';
const tabelas=['admins','admin_sessions','stats','gallery_items','audit_logs','apadrinhamentos','movimentacoes','relatorios_semestrais','admin_mfa','admin_mfa_recovery','admin_mfa_challenges'];
async function fixture(t){
 const root=await realpath(await mkdtemp(join(tmpdir(),'amar-copia-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const origem=join(root,'origem'),destino=join(root,'destino'),repo=join(root,'repo');
 for(const p of [origem,destino,repo,join(origem,galeria)])await mkdir(p);
 // Dados sintéticos; o ensaio não executa pg_restore nem valida dispositivo físico.
 const bytes=Buffer.from('dump sintetico'),foto=Buffer.from('imagem sintetica'),path='teste/foto.webp',file=hash(path)+'.bin';
 await writeFile(join(origem,dump),bytes);
 await writeFile(join(origem,dump+'.sha256'),hash(bytes).toUpperCase()+'  '+dump+'\n');
 const banco={versao:1,tabelas:Object.fromEntries(tabelas.map(k=>[k,{quantidade:k==='gallery_items'?'1':'0',sha256:hash('')}])) ,tabelas_nao_cobertas:[]};
 await writeFile(join(origem,'origem.json'),JSON.stringify(banco));
 await writeFile(join(origem,galeria,file),foto);
 await writeFile(join(origem,galeria,'manifesto.json'),JSON.stringify({bucket:'galeria',count:1,items:[{path,file,bytes:foto.length,sha256:hash(foto)}]}));
 await mkdir(join(origem,'galeria-tentativa-incompleta'));
 return {origem,destino,repo,dump,galeria,confirmar:'DOIS-DISPOSITIVOS-CRIPTOGRAFADOS',file,banco};
}
const win=process.platform==='win32';
test('copia selecionada e marcador final; não sobrescreve nem inclui tentativa incompleta',{skip:win},async t=>{
 const s=await fixture(t),a=await copiar(s),b=await copiar(s);
 assert.notEqual(a,b);
 assert.deepEqual((await readdir(a)).sort(),[dump,dump+'.sha256','origem.json',galeria,'COPIA-VALIDADA.json'].sort());
 assert.deepEqual(await readFile(join(a,galeria,s.file)),await readFile(join(s.origem,galeria,s.file)));
 assert.equal(JSON.parse(await readFile(join(a,'COPIA-VALIDADA.json'),'utf8')).resultado,'integridade-local-conferida');
});
test('dump adulterado rejeitado sem criar copia',{skip:win},async t=>{
 const s=await fixture(t);await writeFile(join(s.origem,dump),'alterado');
 await assert.rejects(copiar(s),/Checksum/);assert.deepEqual(await readdir(s.destino),[]);
});
test('objeto adulterado rejeitado',{skip:win},async t=>{
 const s=await fixture(t);await writeFile(join(s.origem,galeria,s.file),'alterado');
 await assert.rejects(copiar(s),/Integridade/);assert.deepEqual(await readdir(s.destino),[]);
});
test('manifesto incompleto ou divergencia de contagem bloqueiam copia',{skip:win},async t=>{
 const s=await fixture(t);s.banco.tabelas.gallery_items.quantidade='2';
 await writeFile(join(s.origem,'origem.json'),JSON.stringify(s.banco));
 await assert.rejects(copiar(s),/Contagem/);s.banco.tabelas_nao_cobertas=['extra'];
 await writeFile(join(s.origem,'origem.json'),JSON.stringify(s.banco));
 await assert.rejects(copiar(s),/Manifesto incompleto/);
});
test('confirmação, travessia e destino igual ou dentro da origem bloqueados',async t=>{
 const s=await fixture(t);await assert.rejects(copiar({...s,confirmar:''}),/Confirme/);
 await assert.rejects(copiar({...s,galeria:'../galeria'}),/Selecione/);
 await assert.rejects(copiar({...s,destino:s.origem}),/independentes/);
 await assert.rejects(copiar({...s,destino:join(s.origem,galeria)}),/independentes/);
});
test('galeria por link rejeitada antes de copiar',{skip:win},async t=>{
 const s=await fixture(t),original=join(s.origem,galeria),link=join(s.origem,'galeria-2026-12-30T20-03-04-028Z');
 await symlink(original,link,'dir');await assert.rejects(copiar({...s,galeria:link.split('/').pop()}),/link/);
});
