import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,parse} from 'node:path';
import {verificarDestinoBackup} from '../scripts/verificar-destino-backup.mjs';

async function setup(t){
 const root=await realpath(await mkdtemp(join(tmpdir(),'amar-destino-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const repo=join(root,'projeto'),safe=join(root,'privado'),other=join(root,'outro'),sync=join(root,'OneDrive'),sub=join(repo,'sub');
 for(const p of [repo,safe,other,sync,sub])await mkdir(p);
 await writeFile(join(other,'.git'),'gitdir: outro');
 return {root,repo,safe,other,sync,sub};
}
test('destino externo existente é aceito',async t=>{
 const s=await setup(t);assert.equal(await verificarDestinoBackup(s.safe,s.repo),await realpath(s.safe));
});
test('diretório do projeto e subpasta são recusados independentemente do cwd',async t=>{
 const s=await setup(t);for(const p of [s.repo,s.sub])await assert.rejects(verificarDestinoBackup(p,s.repo),/externo ao repositorio/);
});
test('outro repositório Git e OneDrive recusados',async t=>{
 const s=await setup(t);for(const p of [s.other,s.sync])await assert.rejects(verificarDestinoBackup(p,s.repo),/Destino inadequado/);
});
test('links e ancestrais com links recusados',async t=>{
 const s=await setup(t),link=join(s.root,'atalho');await mkdir(join(s.safe,'sub'));
 try{await symlink(s.safe,link,process.platform==='win32'?'junction':'dir')}catch(e){if(process.platform==='win32'&&e.code==='EPERM'){t.skip('Sem permissão para criar junction');return}throw e}
 await assert.rejects(verificarDestinoBackup(link,s.repo),/sem link|Destino inadequado/);
 await assert.rejects(verificarDestinoBackup(join(link,'sub'),s.repo),/Destino inadequado/);
});
test('raiz, arquivo, caminho ausente e argumento vazio recusados',async t=>{
 const s=await setup(t),file=join(s.safe,'arquivo');await writeFile(file,'sintetico');
 for(const p of [parse(s.root).root,file,join(s.safe,'inexistente'),''])await assert.rejects(verificarDestinoBackup(p,s.repo));
});
