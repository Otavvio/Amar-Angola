// Ensaio exclusivamente local para dados sintéticos; sem cliente Supabase.
import {mkdir,mkdtemp,writeFile,realpath,rm} from 'node:fs/promises';
import {join,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validarBackupGaleria,arquivoRegular,hash} from './backup-galeria-integridade.mjs';

const [source,parent,confirm]=process.argv.slice(2);
if(!source||!parent||confirm!=='SOMENTE-DADOS-SINTETICOS')throw Error('Informe origem, diretorio pai existente e SOMENTE-DADOS-SINTETICOS');
const {dir,manifesto:m}=await validarBackupGaleria(source,{portavel:true});
const root=await realpath(parent),repo=await realpath(fileURLToPath(new URL('..',import.meta.url)));
const within=(base,path)=>{const r=relative(base,path);return r===''||(!r.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&r!=='..'&&!isAbsolute(r));};
if(within(dir,root)||within(repo,root)||/onedrive/i.test(root))throw Error('Destino deve ser externo a origem, repositorio e OneDrive');
const dest=await mkdtemp(join(root,'amar-galeria-restaurada-'));
try{
 for(const i of m.items){
  const bytes=await arquivoRegular(dir,i.file);
  if(bytes.length!==i.bytes||hash(bytes)!==i.sha256)throw Error('Origem alterada durante recuperacao');
  const p=join(dest,...i.path.split('/'));
  await mkdir(dirname(p),{recursive:true,mode:0o700});
  await writeFile(p,bytes,{flag:'wx',mode:0o600});
 }
 for(const i of m.items){
  const bytes=await arquivoRegular(dest,i.path);
  if(bytes.length!==i.bytes||hash(bytes)!==i.sha256)throw Error('Divergencia no destino');
 }
 console.log(JSON.stringify({resultado:'conferencia-local-sintetica',objetos:m.count,destino:dest}));
}catch(error){await rm(dest,{recursive:true,force:true});throw error;}
