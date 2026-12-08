import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
async function load(path,session=null){
 const read=async p=>(await readFile(new URL('../'+p,import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'').replace(/export default /g,'').replace(/export /g,'');
 const c=vm.createContext({process:{env:{NODE_ENV:'production',GALLERY_ENABLED:'false'}},verificarSessao:async()=>session,supabaseAdmin:new Proxy({},{get(){throw Error('Banco não deveria ser acessado')}}),console:{error(){}}});
 vm.runInContext(await read('lib/security.js'),c);vm.runInContext(await read(path),c);
 return async(method,query={},body={},headers={origin:'https://example.test',host:'example.test'})=>{
 const res={code:0,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(v){this.body=v;return this}};
 await c.handler({method,query,body,headers},res);return res;
 };
}
for(const path of ['api/financeiro.js','api/relatorios.js','api/gallery/index.js']){
 test(path+' bloqueia método DELETE',async()=>assert.equal((await (await load(path))('DELETE')).code,405));
 test(path+' bloqueia consulta privada sem sessão',async()=>{const r=await (await load(path))('GET',{privada:'1'});assert.equal(r.code,401);assert.equal(r.headers['Cache-Control'],'no-store')});
 test(path+' bloqueia origem externa',async()=>assert.equal((await (await load(path))('POST',{}, {},{origin:'https://other.test',host:'example.test'})).code,403));
 test(path+' rejeita POST inválido autenticado',async()=>assert.equal((await (await load(path,{adminId:'test'}))('POST')).code,400));
}
test('galeria pública desabilitada',async()=>assert.equal((await (await load('api/gallery/index.js'))('GET')).code,503));
test('contador desabilitado sem cookie nem banco',async()=>{const r=await (await load('api/visit.js'))('POST');assert.equal(r.code,200);assert.equal(r.body.contabilizada,false);assert.equal(r.headers['Set-Cookie'],undefined)});
test('contador rejeita GET',async()=>assert.equal((await (await load('api/visit.js'))('GET')).code,405));
test('relatório rejeita página negativa',async()=>assert.equal((await (await load('api/relatorios.js',{adminId:'test'}))('GET',{ano:'2026',semestre:'1',pagina:'-1'})).code,400));
test('financeiro rejeita data inexistente',async()=>assert.equal((await (await load('api/financeiro.js',{adminId:'test'}))('GET',{inicio:'2026-02-30',fim:'2026-03-01'})).code,400));
