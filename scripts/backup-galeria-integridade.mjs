import {readFile,readdir,lstat,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

export const hash=value=>createHash('sha256').update(value).digest('hex');
const MAX_BYTES=5*1024*1024;
// Convenção portátil para recuperação local. Chaves legadas não conformes
// exigem revisão manual, nunca normalização silenciosa ou mudança de nome.
export function caminhoSeguro(path){
 if(typeof path!=='string'||path.length>1024||!path)return false;
 const parts=path.split('/');
 return parts.length<=13&&parts.every(p=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/.test(p)&&!p.endsWith('.')&&!/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(p));
}

export async function arquivoRegular(dir,name,limite=MAX_BYTES){
 const p=join(dir,name),s=await lstat(p);
 if(!s.isFile()||s.isSymbolicLink()||s.size>limite)throw Error('Arquivo irregular ou excede o limite');
 const bytes=await readFile(p);
 if(bytes.length!==s.size)throw Error('Arquivo alterado durante leitura');
 return bytes;
}
export async function validarBackupGaleria(diretorio,{portavel=false}={}){
 const dir=await realpath(diretorio);
 const m=JSON.parse(await arquivoRegular(dir,'manifesto.json',16*1024*1024));
 if(m.bucket!=='galeria'||!Array.isArray(m.items)||m.count!==m.items.length)throw Error('Manifesto invalido');
 const expected=new Set(['manifesto.json']),paths=new Set(),portablePaths=new Set(),folders=new Map();
 for(const i of m.items){
  if(!i||typeof i.path!=='string'||!i.path||paths.has(i.path)||i.file!==hash(i.path)+'.bin'||expected.has(i.file)||!Number.isSafeInteger(i.bytes)||i.bytes<0||i.bytes>MAX_BYTES||typeof i.sha256!=='string'||!/^[a-f0-9]{64}$/.test(i.sha256))throw Error('Entrada invalida');
  if(portavel){
   if(!caminhoSeguro(i.path))throw Error('Chave exige revisao manual para recuperacao local');
   const key=i.path.toLowerCase(),parts=key.split('/'),original=i.path.split('/');
   if(portablePaths.has(key)||folders.has(key))throw Error('Colisao de chave');
   for(let j=1;j<parts.length;j++){const folder=parts.slice(0,j).join('/');const originalFolder=original.slice(0,j).join('/');if(portablePaths.has(folder))throw Error('Colisao entre objeto e diretorio');if(folders.has(folder)&&folders.get(folder)!==originalFolder)throw Error('Colisao de maiusculas em diretorio');folders.set(folder,originalFolder);}
   portablePaths.add(key);
  }
  const bytes=await arquivoRegular(dir,i.file);
  if(bytes.length!==i.bytes||hash(bytes)!==i.sha256)throw Error('Integridade divergente');
  paths.add(i.path);expected.add(i.file);
 }
 const actual=await readdir(dir);
 if(actual.length!==expected.size||actual.some(n=>!expected.has(n)))throw Error('Conteudo divergente do manifesto');
 return {dir,manifesto:m};
}
