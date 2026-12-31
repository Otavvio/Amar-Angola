import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,unlink,symlink,rm,mkdir,readFile,readdir} from 'node:fs/promises';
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

const restore=fileURLToPath(new URL('../scripts/restaurar-backup-galeria-local.mjs',import.meta.url));
async function fixture(t,paths=['sintetico/a.webp','sintetico/sub/b.webp']){
 const parent=await mkdtemp(join(tmpdir(),'amar-restauracao-'));
 t.after(()=>rm(parent,{recursive:true,force:true}));
 const source=join(parent,'origem');await mkdir(source);
 const items=[];
 for(const path of paths){
  const data=Buffer.from('sintetico:'+path), file=hash(path)+'.bin';
  await writeFile(join(source,file),data);
  items.push({path,file,bytes:data.length,sha256:hash(data)});
 }
 await writeFile(join(source,'manifesto.json'),JSON.stringify({bucket:'galeria',count:items.length,items}));
 return {parent,source,items};
}
function runRestore(source,parent,confirm='SOMENTE-DADOS-SINTETICOS'){
 const r=spawnSync(process.execPath,[restore,source,parent,confirm],{encoding:'utf8',timeout:10000});
 assert.ifError(r.error);return r;
}
test('recuperação local preserva caminhos e bytes de dois objetos',async t=>{
 const {parent,source,items}=await fixture(t);
 const r=runRestore(source,parent);
 assert.equal(r.status,0,r.stderr);
 const out=JSON.parse(r.stdout);assert.equal(out.objetos,2);
 for(const i of items)assert.equal(hash(await readFile(join(out.destino,i.path))),i.sha256);
});
test('recuperação local de backup vazio',async t=>{
 const {parent,source}=await fixture(t,[]);
 const r=runRestore(source,parent);assert.equal(r.status,0,r.stderr);
 assert.deepEqual(await readdir(JSON.parse(r.stdout).destino),[]);
});
for(const [nome,paths] of [
 ['travessia',['../fora.webp']],['chave absoluta',['/fora.webp']],['barra invertida',['a\\b.webp']],
 ['nome reservado Windows',['CON.webp']],['colisão case-insensitive',['a.webp','A.webp']],
 ['colisão objeto/pasta',['a','a/b.webp']],['colisão pasta/objeto',['a/b.webp','a']],['colisão de diretórios por caixa',['a/b.webp','A/c.webp']]
]){
 test('recuperação rejeita '+nome,async t=>{
  const {source,parent}=await fixture(t,paths);
  assert.equal(runRestore(source,parent).status,1);
  assert.deepEqual(await readdir(parent),['origem']);
 });
}
test('recuperação rejeita arquivo corrompido sem criar destino',async t=>{
 const {source,parent,items}=await fixture(t);
 await writeFile(join(source,items[0].file),'adulterado');
 assert.equal(runRestore(source,parent).status,1);
 assert.deepEqual(await readdir(parent),['origem']);
});
test('recuperação exige confirmação explícita e destino separado',async t=>{
 const {source,parent}=await fixture(t);
 assert.equal(runRestore(source,parent,'nao').status,1);
 assert.equal(runRestore(source,source).status,1);
 assert.deepEqual(await readdir(parent),['origem']);
});

test('backup legado preserva chave original mas ensaio local exige revisão',async t=>{
 const {source,parent}=await fixture(t,['foto antiga.webp']);
 assert.equal(spawnSync(process.execPath,[validator,source],{encoding:'utf8'}).status,0);
 assert.equal(runRestore(source,parent).status,1);
 assert.deepEqual(await readdir(parent),['origem']);
});

test('recuperação privada exige confirmação e preserva conteúdo sem rede',async t=>{
 const {source,parent,items}=await fixture(t);
 const out=runRestore(source,parent,'VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL');
 assert.equal(out.status,0,out.stderr);
 const r=JSON.parse(out.stdout);assert.equal(r.resultado,'conferencia-local-privada');assert.equal(r.objetos,2);
 for(const i of items)assert.equal(hash(await readFile(join(r.destino,i.path))),i.sha256);
});
test('recuperação privada rejeita origem e destino em repositório Git',async t=>{
 const {source,parent}=await fixture(t);
 await mkdir(join(parent,'.git'));
 assert.equal(runRestore(source,parent,'VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL').status,1);
 assert.deepEqual((await readdir(parent)).sort(),['.git','origem']);
});
test('recuperação privada rejeita destino por link',async t=>{
 const {source,parent}=await fixture(t);
 const real=join(parent,'destino');await mkdir(real);
 const link=join(parent,'atalho');
 try{await symlink(real,link,process.platform==='win32'?'junction':'dir');}
 catch(error){if(process.platform==='win32'&&error.code==='EPERM'){t.skip('Windows sem permissão para link');return;}throw error;}
 assert.equal(runRestore(source,link,'VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL').status,1);
 assert.deepEqual(await readdir(real),[]);
});
