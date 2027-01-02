import {lstat,mkdir,mkdtemp,readFile,copyFile,writeFile} from 'node:fs/promises';
import {constants,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,relative,isAbsolute,sep,parse} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verificarDestinoBackup} from './verificar-destino-backup.mjs';
import {validarBackupGaleria,arquivoRegular} from './backup-galeria-integridade.mjs';
import {compararManifestosBanco} from './comparar-manifestos-banco.mjs';

const repoRoot=fileURLToPath(new URL('../',import.meta.url));
const confirmacao='DOIS-DISPOSITIVOS-CRIPTOGRAFADOS';
const dentro=(a,b)=>{const r=relative(a,b);return !r||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));};
async function digest(dir,name){
 const file=join(dir,name),st=await lstat(file);
 if(!st.isFile()||st.isSymbolicLink())throw Error('Arquivo irregular');
 const h=createHash('sha256');
 for await(const chunk of createReadStream(file))h.update(chunk);
 return h.digest('hex');
}
async function validarBanco(dir,dump){
 const checksum=(await arquivoRegular(dir,dump+'.sha256',4096)).toString('utf8').trim();
 const m=/^([a-fA-F0-9]{64})  ([^\r\n]+)$/.exec(checksum);
 if(!m||m[2]!==dump||await digest(dir,dump)!==m[1].toLowerCase())throw Error('Checksum do banco divergente');
 const origem=JSON.parse(await arquivoRegular(dir,'origem.json',1024*1024));
 compararManifestosBanco(origem,origem);
 return origem;
}
// Não detecta BitLocker, ACL, mídia física ou autenticidade do backup.
// Operador confirma ambas as mídias e mantém os arquivos estáveis durante a cópia.
export async function copiarBackupIndependente({origem,destino,dump,galeria,confirmar,repo=repoRoot}){
 if(confirmar!==confirmacao)throw Error('Confirme dois dispositivos independentes criptografados');
 if(!/^amar-angola-[0-9]{8}T[0-9]{9}Z-[0-9a-f]{32}\.dump$/.test(dump??'')||
    !/^galeria-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(galeria??''))throw Error('Selecione nomes exatos do dump e da galeria');
 const src=await verificarDestinoBackup(origem,repo),dst=await verificarDestinoBackup(destino,repo);
 if(dentro(src,dst)||dentro(dst,src))throw Error('Origem e destino devem ser independentes');
 if(process.platform==='win32'&&parse(src).root.toLowerCase()===parse(dst).root.toLowerCase())throw Error('Use outro volume Windows');
 const gallerySrc=await verificarDestinoBackup(join(src,galeria),repo);
 const banco=await validarBanco(src,dump);
 const {manifesto}=await validarBackupGaleria(gallerySrc,{portavel:true});
 if(BigInt(banco.tabelas.gallery_items.quantidade)!==BigInt(manifesto.count))throw Error('Contagem banco/galeria divergente');
 const arquivoBanco=[dump,dump+'.sha256','origem.json'];
 const arquivosGaleria=['manifesto.json',...manifesto.items.map(x=>x.file)];
 const dir=await mkdtemp(join(dst,'amar-angola-copia-'));
 // Falha deixa diretório incompleto protegido, sem marcador de conclusão.
 const galleryDst=join(dir,galeria);await mkdir(galleryDst,{mode:0o700});
 for(const [a,b,files] of [[src,dir,arquivoBanco],[gallerySrc,galleryDst,arquivosGaleria]]){
  for(const name of files){
   const expected=await digest(a,name);
   await copyFile(join(a,name),join(b,name),constants.COPYFILE_EXCL);
   if(await digest(b,name)!==expected||await digest(a,name)!==expected)throw Error('Copia divergente');
  }
 }
 const recuperado=await validarBanco(dir,dump);
 if(!compararManifestosBanco(banco,recuperado).ok)throw Error('Manifestos do banco divergentes');
 const {manifesto:verificado}=await validarBackupGaleria(galleryDst,{portavel:true});
 if(JSON.stringify(manifesto)!==JSON.stringify(verificado))throw Error('Manifesto da galeria divergente');
 await writeFile(join(dir,'COPIA-VALIDADA.json'),JSON.stringify({versao:1,data_utc:new Date().toISOString(),resultado:'integridade-local-conferida',escopo:'dump, checksum, manifesto e galeria selecionada'},null,2),{flag:'wx',mode:0o600});
 return dir;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==7)throw Error('Uso: origem destino nome-do-dump nome-da-galeria DOIS-DISPOSITIVOS-CRIPTOGRAFADOS');
  const [origem,destino,dump,galeria,confirmar]=process.argv.slice(2);
  const dir=await copiarBackupIndependente({origem,destino,dump,galeria,confirmar});
  console.log('Copia validada: '+dir+'. Independencia fisica, criptografia e restauracao integral exigem evidencia separada.');
 }catch(e){console.error('Copia nao validada. Verifique selecao, integridade e destino; diretorios sem marcador sao incompletos. '+(e.code??''));process.exitCode=1;}
}
