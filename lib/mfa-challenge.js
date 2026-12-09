import {randomBytes,createHash} from 'node:crypto';
export function hashDesafio(token){
 if(typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))throw new Error('Desafio inválido');
 return createHash('sha256').update('amar-angola:mfa:challenge:v1:'+token).digest('hex');
}
export function gerarDesafio(){
 const token=randomBytes(32).toString('hex');
 return {token,hash:hashDesafio(token)};
}
