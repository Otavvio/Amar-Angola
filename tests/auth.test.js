import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const authSource=await readFile(new URL('../lib/auth.js',import.meta.url),'utf8');
const logoutSource=await readFile(new URL('../api/logout.js',import.meta.url),'utf8');
function setup({lookup={data:{id:'s'},error:null},updateError=null,token='valid',origin=true}={}){
 let revoked=0,audits=0,cleared=0;
 const chain={select(){return this},eq(){return this},is(){return this},gt(){return this},async maybeSingle(){if(lookup instanceof Error)throw lookup;return lookup},update(){revoked++;return {eq(){return this},then(resolve){resolve({error:updateError})}}}};
 const context=vm.createContext({supabaseAdmin:{from(){return chain}},jwt:{verify(t){if(t!=='valid')throw Error('invalid');return {sid:'s',adminId:'a'}}},parse(){return token?{admin_session:token}:{}},serialize(){cleared++;return 'cleared'},process:{env:{SESSION_SECRET:'test-only'}},protegerMutacao(req,res){if(!origin)res.status(403).json({});return origin},async auditar(){audits++}});
 const strip=s=>s.replace(/^import .*;\s*$/gm,'').replace(/export default async function handler/,'async function handler').replace(/export (async )?function /g,'$1function ');
 vm.runInContext(strip(authSource)+'\n'+strip(logoutSource),context);
 const headers={};const res={code:0,setHeader(k,v){headers[k]=v},status(c){this.code=c;return this},json(v){this.body=v;return this}};
 return {async run(method='POST'){await context.handler({method,headers:{}},res);return {code:res.code,revoked,audits,cleared,headers}},verify:()=>context.verificarSessao({headers:{}})};
}
test('logout válido revoga e limpa cookie',async()=>{const r=await setup().run();assert.equal(r.code,200);assert.equal(r.revoked,1);assert.equal(r.audits,1);assert.equal(r.cleared,1)});
test('erro de consulta não confirma logout',async()=>{const r=await setup({lookup:{data:null,error:{code:'DB'}}}).run();assert.equal(r.code,503);assert.equal(r.revoked,0);assert.equal(r.cleared,0)});
test('exceção de consulta não confirma logout',async()=>{const r=await setup({lookup:new Error('offline')}).run();assert.equal(r.code,503);assert.equal(r.cleared,0)});
test('erro de revogação não limpa cookie',async()=>{const r=await setup({updateError:{code:'DB'}}).run();assert.equal(r.code,503);assert.equal(r.cleared,0);assert.equal(r.audits,0)});
test('sessão ausente ou inválida limpa cookie',async()=>{for(const token of ['', 'invalid']){const r=await setup({token}).run();assert.equal(r.code,200);assert.equal(r.revoked,0);assert.equal(r.cleared,1)}});
test('sessão expirada ou revogada limpa cookie',async()=>{const r=await setup({lookup:{data:null,error:null}}).run();assert.equal(r.code,200);assert.equal(r.revoked,0)});
test('origem não autorizada bloqueia logout',async()=>{const r=await setup({origin:false}).run();assert.equal(r.code,403);assert.equal(r.revoked,0)});
test('método GET bloqueado',async()=>{const r=await setup().run('GET');assert.equal(r.code,405)});
test('verificação normal falha fechada',async()=>{assert.equal(await setup({lookup:{data:null,error:{code:'DB'}}}).verify(),null)});
