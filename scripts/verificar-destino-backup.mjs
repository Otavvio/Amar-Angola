import {lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join,relative,isAbsolute,parse,sep} from 'node:path';

async function temGit(pasta) {
 try { await lstat(join(pasta,'.git')); return true; }
 catch(error){ if(error.code==='ENOENT') return false; throw error; }
}

// Não prova criptografia nem ACL. O operador deve confirmar ambas e suspender
// mutações durante a captura coordenada. Não aceitar links/junções.
export async function verificarDestinoBackup(destino,repoRoot) {
 if(typeof destino!=='string'||!destino.trim())throw Error('Informe um diretorio de backup existente');
 const dir=resolve(destino);
 if(dir===parse(dir).root||/onedrive/i.test(dir)||/^[\\\\]{2}/.test(dir))throw Error('Destino inadequado');
 const repo=await realpath(repoRoot);
 const info=await lstat(dir);
 if(!info.isDirectory()||info.isSymbolicLink())throw Error('Destino deve ser diretorio sem link');
 for(let p=dir;;p=dirname(p)){
  const st=await lstat(p);
  if(st.isSymbolicLink()||!st.isDirectory()||await temGit(p))throw Error('Destino inadequado: link, juncao ou repositorio Git');
  if(p===dirname(p))break;
 }
 const real=await realpath(dir);
 const rel=relative(repo,real);
 if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw Error('Destino deve ser externo ao repositorio');
 if(/onedrive/i.test(real)||/^[\\\\]{2}/.test(real))throw Error('Destino inadequado');
 return real;
}
