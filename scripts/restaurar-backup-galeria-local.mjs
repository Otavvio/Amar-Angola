// Recuperação exclusivamente local; sem cliente Supabase ou acesso à rede.
// Dados reais exigem confirmação de volume criptografado e ACL restrita.
import {mkdir,mkdtemp,writeFile,realpath,rm} from 'node:fs/promises';
import {join,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validarBackupGaleria,arquivoRegular,hash} from './backup-galeria-integridade.mjs';
import {verificarDestinoBackup} from './verificar-destino-backup.mjs';

const [source,parent,confirm]=process.argv.slice(2);
const privado=confirm==='VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL';
if(!source||!parent||(!privado&&confirm!=='SOMENTE-DADOS-SINTETICOS'))throw Error('Confirme o modo de recuperacao: SOMENTE-DADOS-SINTETICOS ou VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL');
const repo=await realpath(fileURLToPath(new URL('..',import.meta.url)));
const origem=privado?await verificarDestinoBackup(source,repo):source;
const root=privado?await verificarDestinoBackup(parent,repo):await realpath(parent);
const {dir,manifesto:m}=await validarBackupGaleria(origem,{portavel:true});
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
 console.log(JSON.stringify({resultado:privado?'conferencia-local-privada':'conferencia-local-sintetica',objetos:m.count,destino:dest}));
}catch(error){await rm(dest,{recursive:true,force:true});throw error;}
