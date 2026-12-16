import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import vm from 'node:vm';
import {validarEntradaMfa} from '../lib/mfa-validacao.js';
async function load(path,session=null,db=null){
 const read=async p=>(await readFile(new URL('../'+p,import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'').replace(/export default /g,'').replace(/export /g,'');
 const c=vm.createContext({validarEntradaMfa,process:{env:{NODE_ENV:'production',GALLERY_ENABLED:'false'}},verificarSessao:async()=>session,supabaseAdmin:db??new Proxy({},{get(){throw Error('Banco não deveria ser acessado')}}),console:{error(){}}});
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

const cadastro={id:'00000000-0000-4000-8000-000000000001',referencia:' TESTE ',inicio:'2026-01-01'};
const existente={id:cadastro.id,referencia:'TESTE',inicio:cadastro.inicio,created_by:'test'};
function bancoCadastro(insertError,registro=existente,consultaError=null){
 return {from(t){assert.equal(t,'apadrinhamentos');return {insert:async v=>{assert.equal(v.referencia,'TESTE');return {error:insertError}},select(){return {eq(k,v){assert.equal(k,'id');assert.equal(v,cadastro.id);return {maybeSingle:async()=>({data:registro,error:consultaError})}}}}}}};
}
for(const [nome,erro,registro,consulta,status] of [
 ['novo',null,existente,null,201],
 ['repetição idêntica',{code:'23505'},existente,null,200],
 ['referência diferente',{code:'23505'},{...existente,referencia:'OUTRA'},null,409],
 ['administrador diferente',{code:'23505'},{...existente,created_by:'outro'},null,409],
 ['data diferente',{code:'23505'},{...existente,inicio:'2026-01-02'},null,409],
 ['registro ausente',{code:'23505'},null,null,409],
 ['falha de consulta',{code:'23505'},null,{code:'XX000'},503]
]){
 test('apadrinhamento '+nome,async()=>{const h=await load('api/apadrinhamentos.js',{adminId:'test'},bancoCadastro(erro,registro,consulta));const r=await h('POST',{},cadastro);assert.equal(r.code,status);if(status===200)assert.equal(r.body.repetido,true)});
}
test('apadrinhamento sem sessão',async()=>assert.equal((await (await load('api/apadrinhamentos.js'))('POST',{},cadastro)).code,401));

for(const method of ['PATCH','DELETE']){
 test('galeria individual '+method+' exige sessão',async()=>assert.equal((await (await load('api/gallery/[id].js'))(method,{id:'00000000-0000-4000-8000-000000000001'})).code,401));
 test('galeria individual '+method+' rejeita origem externa',async()=>assert.equal((await (await load('api/gallery/[id].js',{adminId:'test'}))(method,{}, {},{origin:'https://other.test',host:'example.test'})).code,403));
 test('galeria individual '+method+' rejeita identificador inválido',async()=>assert.equal((await (await load('api/gallery/[id].js',{adminId:'test'}))(method,{id:'invalid'})).code,400));
}

const mfaBody={challenge:'a'.repeat(64),code:'012345'};
for(const [name,method,body,headers,expected] of [
 ['método GET','GET',mfaBody,undefined,405],
 ['origem externa','POST',mfaBody,{origin:'https://other.test',host:'example.test'},403],
 ['entrada inválida','POST',{...mfaBody,code:123456},undefined,400],
 ['validação indisponível','POST',mfaBody,undefined,503]
]){
 test('MFA '+name+' não emite sessão',async()=>{const r=await (await load('api/session.js'))(method,{acao:'mfa-validar'},body,headers);assert.equal(r.code,expected);assert.equal(r.headers['Cache-Control'],'no-store');assert.equal(r.headers['Set-Cookie'],undefined)});
}

for (const sessao of [null,{adminId:'test'}]) {
 test('sessão GET preserva contrato: '+Boolean(sessao),async()=>{const r=await (await load('api/session.js',sessao))('GET');assert.equal(r.code,200);assert.equal(r.body.logado,Boolean(sessao));assert.equal(r.headers['Cache-Control'],'no-store')});
 test('MFA continua bloqueado mesmo com sessão existente: '+Boolean(sessao),async()=>{const r=await (await load('api/session.js',sessao))('POST',{acao:'mfa-validar'},mfaBody);assert.equal(r.code,503);assert.equal(r.headers['Set-Cookie'],undefined)});
}
test('sessão POST sem seletor rejeitada',async()=>assert.equal((await (await load('api/session.js'))('POST',{},mfaBody)).code,405));
test('seletor MFA duplicado não autoriza POST',async()=>assert.equal((await (await load('api/session.js'))('POST',{acao:['mfa-validar','mfa-validar']},mfaBody)).code,405));
test('rewrite MFA preserva URL e aponta para função de sessão',async()=>{const c=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));assert.ok(c.rewrites.some(r=>r.source==='/api/mfa/validar'&&r.destination==='/api/session?acao=mfa-validar'))});
test('API não excede 12 funções do plano Hobby',async()=>{const paths=await readdir(new URL('../api/',import.meta.url),{recursive:true});assert.ok(paths.filter(p=>/\.(?:js|mjs|cjs|ts|py|go|rb)$/.test(p)).length<=12)});

const movimento={id:'00000000-0000-4000-8000-000000000002',tipo:'doacao',valor:12.34,data:'2026-01-02',descricao:' TESTE '};
const movimentoExistente={...movimento,descricao:'TESTE',apadrinhamento_id:null,created_by:'test'};
function bancoMovimento(insertError=null,registro=movimentoExistente,consultaError=null){
 return {from(t){assert.equal(t,'movimentacoes');return {insert:async v=>{assert.equal(v.descricao,'TESTE');assert.equal(v.valor,movimento.valor);return {error:insertError}},select(){return {eq(k,v){assert.equal(k,'id');assert.equal(v,movimento.id);return {maybeSingle:async()=>({data:registro,error:consultaError})}}}}}}};
}
for(const [nome,erro,registro,consulta,status] of [
 ['novo',null,movimentoExistente,null,201],
 ['repetição idêntica',{code:'23505'},movimentoExistente,null,200],
 ['valor divergente',{code:'23505'},{...movimentoExistente,valor:12.35},null,409],
 ['autor divergente',{code:'23505'},{...movimentoExistente,created_by:'outro'},null,409],
 ['falha ao consultar repetição',{code:'23505'},null,{code:'DB'},503]
]){
 test('movimentação '+nome,async()=>{const r=await (await load('api/financeiro.js',{adminId:'test'},bancoMovimento(erro,registro,consulta)))('POST',{},movimento);assert.equal(r.code,status);if(status===200)assert.equal(r.body.repetido,true)});
}
for(const valor of [12.340001,0.001,1.9999,0,-1,10000000000,NaN,Infinity,'12.34']){
 test('movimentação rejeita valor inválido '+String(valor),async()=>{const r=await (await load('api/financeiro.js',{adminId:'test'}))('POST',{},{...movimento,valor});assert.equal(r.code,400)});
}
for(const valor of [0.01,0.29,1.01,9999999999.99]){
 test('movimentação aceita centavos exatos '+valor,async()=>{const db={from(){return {insert:async v=>{assert.equal(v.valor,valor);return {error:null}}}}};const r=await (await load('api/financeiro.js',{adminId:'test'},db))('POST',{},{...movimento,valor});assert.equal(r.code,201)});
}
for(const [nome,data,error,status] of [['válido',true,null,200],['repetido',false,null,409],['falha',null,{code:'DB'},503]]){
 test('cancelamento '+nome,async()=>{const db={async rpc(n,args){assert.equal(n,'cancelar_movimentacao');assert.equal(args.p_motivo,'TESTE');assert.equal(args.p_admin,'test');return {data,error}}};const r=await (await load('api/financeiro.js',{adminId:'test'},db))('PATCH',{},{id:movimento.id,motivo:' TESTE '});assert.equal(r.code,status)});
}
function bancoResumo(paginas,erro=null){
 let consultas=0;
 return {from(t){if(t==='movimentacoes')return {select(){return this},is(k,v){assert.equal(k,'cancelado_em');assert.equal(v,null);return this},gte(){return this},lte(){return this},order(){return this},async range(a,b){assert.equal(a,consultas*500);assert.equal(b,a+499);return {data:paginas[consultas++]??[],error:erro}}};if(t==='apadrinhamentos')return {select(){return this},lte(){return this},async or(){return {count:2,error:null}}};assert.equal(t,'stats');return {select(){return this},eq(){return this},async single(){return {data:{visitas:3},error:null}}}}};
}
test('resumo pagina e soma centavos sem arredondar totais',async()=>{const lote=Array.from({length:500},()=>({tipo:'doacao',valor:0.29,data:'2026-01-02'}));const restantes=[{tipo:'apadrinhamento',valor:20.01,data:'2026-02-01'},{tipo:'despesa',valor:200.02,data:'2026-02-05'}];const r=await (await load('api/resumo.js',{adminId:'test'},bancoResumo([lote,restantes])))('GET',{inicio:'2026-01-01',fim:'2026-03-31'});assert.equal(r.code,200);assert.equal(r.body.doacoes_centavos,'14500');assert.equal(r.body.receitas_centavos,'16501');assert.equal(r.body.saldo_periodo_centavos,'-3501');assert.equal(r.body.meses[2].receitas_centavos,'0');assert.equal(r.body.apadrinhamentos_ativos,2)});
test('resumo falha fechado em erro de banco',async()=>{const r=await (await load('api/resumo.js',{adminId:'test'},bancoResumo([],{code:'DB'})))('GET',{inicio:'2026-01-01',fim:'2026-01-31'});assert.equal(r.code,503)});
test('resumo rejeita intervalo superior a 366 dias',async()=>{const r=await (await load('api/resumo.js',{adminId:'test'}))('GET',{inicio:'2024-01-01',fim:'2026-01-01'});assert.equal(r.code,400)});
