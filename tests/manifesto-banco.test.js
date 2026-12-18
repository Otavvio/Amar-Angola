import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compararManifestosBanco} from '../scripts/comparar-manifestos-banco.mjs';
const nomes=['admins','admin_sessions','stats','gallery_items','audit_logs','apadrinhamentos','movimentacoes','relatorios_semestrais','admin_mfa','admin_mfa_recovery','admin_mfa_challenges'];
const fixture=()=>({versao:1,tabelas:Object.fromEntries(nomes.map(k=>[k,{quantidade:'0',sha256:'a'.repeat(64)}])),tabelas_nao_cobertas:[]});
test('manifesto aceita igualdade independente da ordem das tabelas',()=>{
 const a=fixture(),b=fixture();b.tabelas=Object.fromEntries(Object.entries(b.tabelas).reverse());
 assert.deepEqual(compararManifestosBanco(a,b),{ok:true,divergencias:[]});
});
test('manifesto detecta conteúdo divergente mesmo com contagem igual',()=>{
 const a=fixture(),b=fixture();b.tabelas.movimentacoes.sha256='b'.repeat(64);
 assert.deepEqual(compararManifestosBanco(a,b),{ok:false,divergencias:['movimentacoes']});
});
test('manifesto compara contagens exatas como texto sem perda numérica',()=>{
 const a=fixture(),b=fixture();a.tabelas.admins.quantidade='9007199254740992';b.tabelas.admins.quantidade='9007199254740993';
 assert.deepEqual(compararManifestosBanco(a,b),{ok:false,divergencias:['admins']});
});
test('manifesto rejeita tabela ausente, extra ou não coberta',()=>{
 const a=fixture();for(const b of [fixture(),fixture(),fixture()].map((b,i)=>{if(i===0)delete b.tabelas.admins;if(i===1)b.tabelas.outro={quantidade:'0',sha256:'a'.repeat(64)};if(i===2)b.tabelas_nao_cobertas=['nova'];return b;}))assert.throws(()=>compararManifestosBanco(a,b));
});
test('manifesto rejeita versão e contagem ou digest malformados',()=>{
 const a=fixture();
 for(const v of [null,{}, {...fixture(),versao:2}, {...fixture(),tabelas_nao_cobertas:null}])assert.throws(()=>compararManifestosBanco(a,v));
 for(const v of [0,'01','-1','1.5']){const b=fixture();b.tabelas.admins.quantidade=v;assert.throws(()=>compararManifestosBanco(a,b));}
 const b=fixture();b.tabelas.admins.sha256='x';assert.throws(()=>compararManifestosBanco(a,b));
});
