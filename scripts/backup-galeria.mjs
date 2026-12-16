import {createClient} from '@supabase/supabase-js';
import {mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const root=await realpath(process.argv[2]||'.');
const repo=await realpath(process.cwd());
if(root===repo||root.startsWith(repo+ (process.platform==='win32'?'\\':'/'))||/onedrive/i.test(root))throw Error('Destino deve ser externo ao repositorio e OneDrive');
if(process.argv[3]!=='VOLUME-CRIPTOGRAFADO')throw Error('Confirme armazenamento criptografado e mutacoes suspensas');
const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(url!=='https://wkvdbtwswnvcakvuvvwg.supabase.co'||!key)throw Error('Configuracao ausente ou projeto incorreto');
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const bucket=client.storage.from('galeria');
const dest=join(root,'galeria-'+new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(dest,{mode:0o700});
const items=[];
async function walk(prefix='',depth=0){
 if(depth>12)throw Error('Profundidade inesperada');
 for(let offset=0;;offset+=100){
  const {data,error}=await bucket.list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
  if(error||!Array.isArray(data))throw Error('Falha na listagem');
  for(const item of data){
   if(!item.name||item.name==='.'||item.name==='..'||/[\\/]/.test(item.name))throw Error('Nome inesperado');
   const path=prefix?prefix+'/'+item.name:item.name;
   if(!item.id){await walk(path,depth+1);continue;}
   const {data:blob,error:err}=await bucket.download(path);
   if(err||!blob)throw Error('Falha no download');
   const bytes=Buffer.from(await blob.arrayBuffer());
   if(bytes.length>5*1024*1024)throw Error('Objeto excede limite do bucket');
   const sha256=createHash('sha256').update(bytes).digest('hex');
   const file=createHash('sha256').update(path).digest('hex')+'.bin';
   await writeFile(join(dest,file),bytes,{flag:'wx',mode:0o600});
   items.push({path,file,bytes:bytes.length,sha256});
  }
  if(data.length<100)break;
 }
}
try{
 await walk();
 await writeFile(join(dest,'manifesto.json'),JSON.stringify({bucket:'galeria',created_at:new Date().toISOString(),count:items.length,items},null,2),{flag:'wx',mode:0o600});
 console.log('Exportacao concluida: '+items.length+' objetos. Validacao independente pendente.');
}catch{console.error('Exportacao incompleta: manter destino protegido, nao usar como backup valido.');process.exitCode=1;}
