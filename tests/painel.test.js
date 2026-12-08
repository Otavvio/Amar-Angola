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
