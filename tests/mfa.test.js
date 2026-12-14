import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {criptografarSegredo,descriptografarSegredo} from '../lib/mfa-crypto.js';
const id='00000000-0000-4000-8000-000000000001';
const secret='JBSWY3DPEHPK3PXP';
test('MFA criptografia autenticada e isolamento por conta',()=>{
 const old=process.env.MFA_ENCRYPTION_KEY;
 try{
 process.env.MFA_ENCRYPTION_KEY=randomBytes(32).toString('hex');
 const a=criptografarSegredo(secret,id),b=criptografarSegredo(secret,id);
 assert.notEqual(a,b);assert.equal(descriptografarSegredo(a,id),secret);
 assert.throws(()=>descriptografarSegredo(a,'00000000-0000-4000-8000-000000000002'));
 assert.throws(()=>descriptografarSegredo(a.slice(0,-1)+(a.endsWith('0')?'1':'0'),id));
 delete process.env.MFA_ENCRYPTION_KEY;
 assert.throws(()=>criptografarSegredo(secret,id));
 }finally{if(old===undefined)delete process.env.MFA_ENCRYPTION_KEY;else process.env.MFA_ENCRYPTION_KEY=old;}
});

import {gerarCodigosRecuperacao,hashCodigoRecuperacao} from '../lib/mfa-recovery.js';
test('recuperação gera dez códigos únicos e hashes de 256 bits',()=>{const c=gerarCodigosRecuperacao();assert.equal(c.length,10);assert.equal(new Set(c).size,10);for(const v of c){assert.match(v,/^[0-9A-F]{4}(?:-[0-9A-F]{4}){7}$/);assert.match(hashCodigoRecuperacao(v),/^[0-9a-f]{64}$/);assert.equal(hashCodigoRecuperacao(v),hashCodigoRecuperacao(v.toLowerCase().replace(/-/g,'')));}});
test('recuperação rejeita entradas inválidas',()=>{for(const v of [null,123,'123456','Z'.repeat(32),'A'.repeat(65)])assert.throws(()=>hashCodigoRecuperacao(v));});

import {gerarDesafio,hashDesafio} from '../lib/mfa-challenge.js';
test('desafios aleatórios e hash consistente',()=>{const a=gerarDesafio(),b=gerarDesafio();assert.match(a.token,/^[0-9a-f]{64}$/);assert.notEqual(a.token,b.token);assert.notEqual(a.token,a.hash);assert.equal(hashDesafio(a.token),a.hash);});
test('desafios malformados são rejeitados',()=>{for(const v of [null,123,'a'.repeat(63),'g'.repeat(64),'a'.repeat(65)])assert.throws(()=>hashDesafio(v));});

import {criarEstadoMfa} from '../lib/mfa-interface-state.js';
test('estado MFA expira em cinco minutos',()=>{let now=1000;const s=criarEstadoMfa(()=>now);s.iniciar('a'.repeat(64));assert.equal(s.obter(),'a'.repeat(64));now+=300000;assert.equal(s.obter(),null)});
test('estado MFA cancela e rejeita desafio inválido',()=>{const s=criarEstadoMfa();s.iniciar('b'.repeat(64));s.cancelar();assert.equal(s.obter(),null);s.iniciar('c'.repeat(64));assert.throws(()=>s.iniciar('invalido'));assert.equal(s.obter(),null)});

import {validarEntradaMfa,limitarDesafioMfa,limitarContaMfa} from '../lib/mfa-validacao.js';
test('entrada MFA preserva zeros e rejeita formatos inválidos',()=>{const challenge='a'.repeat(64);assert.equal(validarEntradaMfa({challenge,code:'012345'}).code,'012345');for(const code of [123456,'12345','1234567','abcdef'])assert.equal(validarEntradaMfa({challenge,code}),null);assert.equal(validarEntradaMfa({challenge:'x',code:'012345'}),null)});
test('limitadores MFA rejeitam respostas não afirmativas e propagam falhas',async()=>{const limiter={limit:async()=>({success:false})};assert.equal(await limitarDesafioMfa('a'.repeat(64),limiter),false);assert.equal(await limitarContaMfa(id,limiter),false);await assert.rejects(limitarContaMfa(id,{limit:async()=>{throw Error('Redis indisponível')}}));await assert.rejects(limitarContaMfa('inválido',limiter))});
