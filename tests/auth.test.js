import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const authSource=await readFile(new URL('../lib/auth.js',import.meta.url),'utf8');
const logoutSource=await readFile(new URL('../api/logout.js',import.meta.url),'utf8');
function setup({lookup={data:{id:'s'},error:null},updateError=null,rpcData=undefined,token='valid',origin=true}={}){
 let revoked=0,audits=0,cleared=0;
 const chain={select(){return this},eq(){return this},is(){return this},gt(){return this},async maybeSingle(){if(lookup instanceof Error)throw lookup;return lookup},update(){revoked++;if(updateError instanceof Error)throw updateError;return {eq(){return this},then(resolve){resolve({error:updateError})}}}};
 const assertRpc=(name,args)=>{assert.equal(name,'validar_sessao_ativa');assert.equal(args.p_sid,'s');assert.equal(args.p_admin,'a')};
 const context=vm.createContext({supabaseAdmin:{from(){return chain},async rpc(name,args){assertRpc(name,args);if(lookup instanceof Error)throw lookup;return {data:rpcData===undefined?Boolean(lookup.data):rpcData,error:lookup.error}}},jwt:{verify(t){if(t!=='valid')throw Error('invalid');return {sid:'s',adminId:'a'}}},parse(){return token?{admin_session:token}:{}},serialize(){cleared++;return 'cleared'},process:{env:{SESSION_SECRET:'test-only'}},protegerMutacao(req,res){if(!origin)res.status(403).json({});return origin},async auditar(){audits++}});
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

const loginSource=await readFile(new URL('../api/login.js',import.meta.url),'utf8');
async function loginTest({ip=true,account=true,fail=false,forwarded='192.0.2.1'}={}){
 const calls=[],events=[];
 const c=vm.createContext({console:{warn(v){events.push(JSON.parse(v))}},Buffer,process:{env:{VERCEL:'1'}},createHash:()=>({update(v){calls.push(v);return this},digest(){return 'hash'}}),protegerMutacao:()=>true,loginRatelimit:{async limit(k){calls.push(k);return {success:ip}}},loginAccountRatelimit:{async limit(k){calls.push(k);if(fail)throw Error('offline');return {success:account}}},supabaseAdmin:{from(){throw Error('Não deve consultar banco')}}});
 vm.runInContext(loginSource.replace(/^import .*;\s*$/gm,'').replace('export default async function','async function'),c);
 const res={status(n){this.code=n;return this},json(){return this},setHeader(){}};
 await c.handler({method:'POST',headers:{'x-vercel-forwarded-for':forwarded,'x-forwarded-for':'198.51.100.1'},body:{username:'Admin',password:'teste'}},res);
 return {code:res.code,calls,events};
}
test('login bloqueia IP antes de consultar banco',async()=>{const r=await loginTest({ip:false});assert.equal(r.code,429);assert.deepEqual(r.calls,['192.0.2.1'])});
test('login bloqueia conta independentemente do IP',async()=>{const r=await loginTest({account:false});assert.equal(r.code,429);assert.deepEqual(r.calls,['192.0.2.1','admin','hash'])});
test('login falha fechado se limitador de conta indisponível',async()=>assert.equal((await loginTest({fail:true})).code,503));

test('evento de limite não registra credenciais nem IP',async()=>{const r=await loginTest({account:false});assert.equal(r.events.length,1);assert.equal(r.events[0].evento,'login_limite_conta');assert.deepEqual(Object.keys(r.events[0]).sort(),['categoria','evento'])});

async function loginMfaTest({enabled=true,lookupError=false,insertError=false,adminResult,mfaResult,challengeResult,sessionResult,senhaOk=true}={}){
 let sessions=0,cookies=0,challenge=null;
 const c=vm.createContext({console,Buffer,process:{env:{}},createHash:()=>({update(){return this},digest(){return 'hash'}}),protegerMutacao:()=>true,loginRatelimit:{async limit(){return {success:true}}},loginAccountRatelimit:{async limit(){return {success:true}}},bcrypt:{async compare(){return senhaOk},async hash(){return 'hash-sintetico'}},gerarDesafio:()=>({token:'token-teste',hash:'hash-teste'}),criarCookieSessao(){cookies++;return 'cookie'},async auditar(){},supabaseAdmin:{from(table){return {select(){return this},eq(){return this},async maybeSingle(){return table==='admins'?(adminResult??{data:{id:'a',username:'admin',password_hash:'fake'},error:null}):(mfaResult??{data:enabled?{enabled_at:'now'}:null,error:lookupError?{}:null})},insert(v){if(table==='admin_mfa_challenges'){challenge=v;return Promise.resolve(challengeResult??{error:insertError?{}:null})}sessions++;return this},async single(){return sessionResult??{data:{id:'s'},error:null}}}}}});
 vm.runInContext(loginSource.replace(/^import .*;\s*$/gm,'').replace('export default async function','async function'),c);
 const res={status(n){this.code=n;return this},json(v){this.body=v;return this},setHeader(){}};
 await c.handler({method:'POST',headers:{},body:{username:'admin',password:'teste'}},res);
 return {code:res.code,body:res.body,sessions,cookies,challenge};
}
test('conta MFA ativa recebe desafio sem sessão',async()=>{const r=await loginMfaTest();assert.equal(r.code,202);assert.equal(r.body.challenge,'token-teste');assert.equal(r.challenge.token_hash,'hash-teste');assert.equal(r.sessions,0);assert.equal(r.cookies,0)});
test('conta sem MFA mantém login existente',async()=>{const r=await loginMfaTest({enabled:false});assert.equal(r.code,200);assert.equal(r.sessions,1);assert.equal(r.cookies,1)});
test('falhas MFA não liberam sessão',async()=>{for(const opts of [{lookupError:true},{insertError:true}]){const r=await loginMfaTest(opts);assert.equal(r.code,503);assert.equal(r.sessions,0);assert.equal(r.cookies,0)}});

test('login retorna 503 quando consulta ao banco lança exceção',async()=>{const r=await loginTest();assert.equal(r.code,503);assert.equal(r.events[0].evento,'login_falha_backend');});

test('login trata cabeçalho IP não textual',async()=>{const r=await loginTest({ip:false,forwarded:['192.0.2.1']});assert.equal(r.code,429);assert.deepEqual(r.calls,['desconhecido']);});

test('exceção durante revogação não limpa cookie nem confirma logout',async()=>{const r=await setup({updateError:new Error('offline')}).run();assert.equal(r.code,503);assert.equal(r.cleared,0);assert.equal(r.audits,0)});
test('resposta não booleana de sessão não confirma logout',async()=>{for(const rpcData of [null,{},'true',1]){const r=await setup({rpcData}).run();assert.equal(r.code,503);assert.equal(r.revoked,0);assert.equal(r.cleared,0)}});

test('login falha fechado diante de respostas não booleanas dos limitadores',async()=>{
 for(const value of ['false','true',1,0,null,{}]){
  for(const opts of [{ip:value},{account:value}]){
   const r=await loginTest(opts);assert.equal(r.code,503);
  }
 }
});
test('login rejeita resposta incompleta ou inválida de administradores',async()=>{
 for(const adminResult of [{},{data:{id:'a'},error:null},{data:{id:'a',username:'admin',password_hash:'fake'}}]){
  const r=await loginMfaTest({adminResult});assert.equal(r.code,503);assert.equal(r.sessions,0);assert.equal(r.cookies,0);
 }
});
test('login não presume MFA desativado quando resposta do banco é malformada',async()=>{
 for(const mfaResult of [{},{data:{},error:null},{data:{enabled_at:false},error:null},{data:null}]){
  const r=await loginMfaTest({mfaResult});assert.equal(r.code,503);assert.equal(r.sessions,0);assert.equal(r.cookies,0);
 }
});
test('login rejeita resposta incompleta de criação de desafio',async()=>{
 const r=await loginMfaTest({challengeResult:{}});assert.equal(r.code,503);assert.equal(r.cookies,0);assert.equal(r.sessions,0);
});
test('login não emite cookie com resposta inválida de sessão',async()=>{
 for(const sessionResult of [{},{data:{},error:null},{data:{id:'s'}},{data:{id:1},error:null}]){
  const r=await loginMfaTest({enabled:false,sessionResult});assert.equal(r.code,503);assert.equal(r.cookies,0);
 }
});
test('conta com registro MFA desativado explicitamente mantém login convencional',async()=>{
 const r=await loginMfaTest({mfaResult:{data:{enabled_at:null},error:null}});assert.equal(r.code,200);assert.equal(r.cookies,1);
});

test('credenciais inválidas não consultam MFA nem criam sessão',async()=>{
 for(const opts of [{adminResult:{data:null,error:null}},{senhaOk:false}]){
  const r=await loginMfaTest(opts);assert.equal(r.code,401);assert.equal(r.cookies,0);assert.equal(r.sessions,0);assert.equal(r.challenge,null);
 }
});
