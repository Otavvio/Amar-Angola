import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const hash=value=>createHash('sha256').update(value).digest('hex');
const validator=fileURLToPath(new URL('../scripts/validar-backup-galeria.mjs',import.meta.url));
const cases=[
 ['válido',true],['vazio',true],['adulterado',false],['ausente',false],
 ['extra',false],['duplicado',false],['link simbólico',false],['caminho inválido',false]
];
for(const [nome,aceitar] of cases){
 test('backup galeria: '+nome,async t=>{
  const dir=await mkdtemp(join(tmpdir(),'amar-backup-teste-'));
  try{
   const path='sintetico/teste.webp',data=Buffer.from('conteúdo sintético');
   const file=hash(path)+'.bin',full=join(dir,file);
   const m={bucket:'galeria',count:1,items:[{path,file,bytes:data.length,sha256:hash(data)}]};
   await writeFile(full,data);
   switch(nome){
    case 'vazio': await unlink(full);m.count=0;m.items=[];break;
    case 'adulterado': await writeFile(full,'adulterado');break;
    case 'ausente': await unlink(full);break;
    case 'extra': await writeFile(join(dir,'extra.bin'),'x');break;
    case 'duplicado': m.items.push({...m.items[0]});m.count=2;break;
    case 'link simbólico': {
     await unlink(full);
     try { await symlink(join(dir,'manifesto.json'),full,'file'); }
     catch(error){if(process.platform==='win32'&&error.code==='EPERM'){t.skip('Ambiente Windows sem permissão para symlink');return;}throw error;}
     break;
    }
    case 'caminho inválido': m.items[0].file='../fora.bin';break;
   }
   await writeFile(join(dir,'manifesto.json'),JSON.stringify(m));
   const result=spawnSync(process.execPath,[validator,dir],{encoding:'utf8',timeout:10000});
   assert.ifError(result.error);
   assert.equal(result.status,aceitar?0:1,result.stdout+'\n'+result.stderr);
  }finally{await rm(dir,{recursive:true,force:true});}
 });
}
