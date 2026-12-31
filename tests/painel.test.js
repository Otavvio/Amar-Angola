import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../painel.js',import.meta.url),'utf8');
const extract=prefix=>{const line=source.split('\n').find(l=>l.startsWith(prefix));assert.ok(line,prefix);return line};
function setup(){
 const elements=new Map();
 function element(){return {children:[],hidden:false,textContent:'',append(...items){this.children.push(...items)},replaceChildren(){this.children=[];this.textContent=''},addEventListener(){}}}
 const $=id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)};
 const c=vm.createContext({$,document:{createElement:element},URLSearchParams,rf:{elements:{ano:{value:'2026'},semestre:{value:'1'}}},rv:0,limparRelatorio(){},api:async q=>{c.query=q;return {relatorios:[],total:101,mais:true}},run(){}});
 vm.runInContext(['function moeda','const relatorioHomologacao','function mostrarConsolidado','async function consultarVersoes'].map(extract).join('\n'),c);
 return {c,$};
}
test('formatação exata de centavos e zero',()=>{const {c}=setup();assert.equal(c.moeda('0'),'R$\u00a00,00');assert.equal(c.moeda('15001'),'R$\u00a0150,01')});
test('saldo negativo preserva sinal',()=>{assert.equal(setup().c.moeda('-75'),'-R$\u00a00,75')});
test('centavos acima do limite seguro de Number',()=>{assert.equal(setup().c.moeda('9007199254740993'),'R$\u00a090.071.992.547.409,93')});
const report={id:'04913e45-7929-4c81-9a55-ce6cd79f1dbf',versao:1,created_at:'2026-12-04T12:00:00Z',motivo:'teste',resumo:{inicio:'2026-01-01',fim:'2026-06-30',doacoes_centavos:'0',contribuicoes_centavos:'0',receitas_centavos:'0',despesas_centavos:'0',saldo_periodo_centavos:'0',meses:[]}};
test('relatório fictício exibe aviso no conteúdo consolidado',()=>{const {c,$}=setup();c.mostrarConsolidado(report);assert.equal($('conteudoConsolidado').children[0].className,'aviso-homologacao');assert.match($('conteudoConsolidado').children[0].textContent,/SEM VALIDADE/)});
test('outro relatório não herda aviso',()=>{const {c,$}=setup();c.mostrarConsolidado(report);c.mostrarConsolidado({...report,id:'outro'});assert.ok(!$('conteudoConsolidado').children.some(p=>p.className==='aviso-homologacao'))});
test('paginação envia índice e exibe controles',async()=>{const {c,$}=setup();await c.consultarVersoes(0);assert.match(c.query,/pagina=0/);const items=$('versoesRelatorio').children;assert.equal(items.at(-2).disabled,true);assert.equal(items.at(-1).disabled,false)});

test('segunda versão fictícia também recebe aviso',()=>{const {c,$}=setup();c.mostrarConsolidado({...report,id:'d2326a70-9e54-4124-836c-1f7b948b4d91'});assert.equal($('conteudoConsolidado').children[0].className,'aviso-homologacao')});
test('detalhamento mensal apresenta quatro indicadores',()=>{const {c,$}=setup();c.mostrarConsolidado({...report,resumo:{...report.resumo,meses:[{mes:'2026-01',receitas_centavos:'10000',despesas_centavos:'0',apadrinhamentos_ativos:2,apadrinhamentos_novos:3,apadrinhamentos_encerrados:1,contribuicoes_centavos:'10000'}]}});assert.ok($('conteudoConsolidado').children.some(p=>/Ativos no fim do mês: 2.*Novos: 3.*Encerrados: 1.*100,00/.test(p.textContent)))});
test('relatório histórico não inventa indicadores',()=>{const {c,$}=setup();c.mostrarConsolidado({...report,resumo:{...report.resumo,meses:[{mes:'2026-01',receitas_centavos:'0',despesas_centavos:'0'}]}});assert.ok($('conteudoConsolidado').children.some(p=>/indisponível nesta versão histórica/.test(p.textContent)))});
test('vínculo elegível respeita início e encerramento inclusivos',()=>{const c=vm.createContext({});vm.runInContext(extract('function vinculoElegivel'),c);const v={inicio:'2026-01-10',encerramento:'2026-04-15'};for(const d of ['2026-01-10','2026-02-01','2026-04-15'])assert.equal(c.vinculoElegivel(v,d),true);for(const d of ['','2026-01-09','2026-04-16'])assert.equal(c.vinculoElegivel(v,d),false);assert.equal(c.vinculoElegivel({...v,encerramento:null},'2026-12-01'),true)});

test('terceira versão fictícia também recebe aviso',()=>{const {c,$}=setup();c.mostrarConsolidado({...report,id:'5f45bbbb-e34a-4fde-a738-23b7e2953241',versao:3});assert.equal($('conteudoConsolidado').children[0].className,'aviso-homologacao')});

async function loginInterface(result){
 let submit,task,refreshes=0,visible=true;
 const status={textContent:''},form={elements:{password:{value:'senha-sintetica'}},querySelector(){return {}}};
 const c=vm.createContext({$:()=>({addEventListener:(event,fn)=>{submit=fn}}),FormData:class{constructor(){return [['username','teste'],['password','senha-sintetica']]}},run:(button,fn)=>{task=fn()},api:async()=>result,show:value=>{visible=value},status,refresh:async()=>{refreshes++}});
 vm.runInContext(extract("$('loginForm').addEventListener"),c);
 submit({preventDefault(){},currentTarget:form});await task;
 return {refreshes,visible,status:status.textContent,password:form.elements.password.value};
}
test('desafio MFA mantém dashboard bloqueado e não atualiza sessão',async()=>{const r=await loginInterface({mfa_required:true,challenge:'sintetico'});assert.equal(r.visible,false);assert.equal(r.refreshes,0);assert.match(r.status,/segundo fator/);assert.equal(r.password,'')});
test('login convencional continua consultando sessão',async()=>{const r=await loginInterface({ok:true});assert.equal(r.refreshes,1);assert.equal(r.password,'')});

test('nova versão identificada pelo motivo recebe aviso de homologação',()=>{const {c,$}=setup();for(const motivo of ['[HOMOLOGAÇÃO] TESTE FINAL',' [homologacao] teste','[HOMOLOGAÇÃO]']){c.mostrarConsolidado({...report,id:'nova-versao-sintetica',motivo});assert.equal($('conteudoConsolidado').children[0].className,'aviso-homologacao')}});
test('menção comum a homologação não classifica relatório oficial como teste',()=>{const {c,$}=setup();c.mostrarConsolidado({...report,id:'oficial-sintetico',motivo:'Prestação de contas após homologação'});assert.ok(!$('conteudoConsolidado').children.some(p=>p.className==='aviso-homologacao'))});
test('nova versão identificada também recebe aviso na listagem',async()=>{const {c,$}=setup();c.api=async()=>({relatorios:[{...report,id:'novo-teste',motivo:'[HOMOLOGAÇÃO] TESTE FINAL'}],total:1,mais:false});await c.consultarVersoes();assert.match($('versoesRelatorio').children[0].textContent,/TESTE DE HOMOLOGAÇÃO/)});
