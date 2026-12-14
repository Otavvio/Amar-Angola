import {hashDesafio} from './mfa-challenge.js';
export function validarEntradaMfa(body){
 if(!body||typeof body.code!=='string'||!/^[0-9]{6}$/.test(body.code))return null;
 try{return {hash:hashDesafio(body.challenge),code:body.code}}catch{return null}
}
// Dependências explícitas para testes isolados; falhas devem propagar ao handler.
export async function limitarDesafioMfa(hash,limiter){
 return (await limiter.limit(hash)).success===true;
}
export async function limitarContaMfa(adminId,limiter){
 if(typeof adminId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId))throw Error('Conta inválida');
 return (await limiter.limit(adminId.toLowerCase())).success===true;
}
