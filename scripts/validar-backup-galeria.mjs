import {readFile,readdir,lstat,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
if(!process.argv[2])throw Error('Informe diretorio do backup');
const dir=await realpath(process.argv[2]);
async function regular(name){
 const p=join(dir,name),s=await lstat(p);
 if(!s.isFile()||s.isSymbolicLink())throw Error('Arquivo irregular');
 return readFile(p);
}
const m=JSON.parse(await regular('manifesto.json'));
if(m.bucket!=='galeria'||!Array.isArray(m.items)||m.count!==m.items.length)throw Error('Manifesto invalido');
const expected=new Set(['manifesto.json']),paths=new Set();
for(const i of m.items){
 if(typeof i.path!=='string'||!i.path||paths.has(i.path)||i.file!==hash(i.path)+'.bin'||expected.has(i.file)||!Number.isSafeInteger(i.bytes)||i.bytes<0||!/^[a-f0-9]{64}$/.test(i.sha256))throw Error('Entrada invalida');
 const bytes=await regular(i.file);
 if(bytes.length!==i.bytes||hash(bytes)!==i.sha256)throw Error('Integridade divergente');
 paths.add(i.path);expected.add(i.file);
}
const actual=await readdir(dir);
if(actual.length!==expected.size||actual.some(n=>!expected.has(n)))throw Error('Conteudo divergente do manifesto');
console.log('Integridade conferida: '+m.count+' objetos. Completude na origem e restauracao ainda pendentes.');
