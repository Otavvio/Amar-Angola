import {randomBytes,createHash} from 'node:crypto';
export function gerarCodigosRecuperacao(){
  const codigos=new Set();
  while(codigos.size<10)codigos.add(randomBytes(16).toString('hex').toUpperCase().match(/.{4}/g).join('-'));
  return [...codigos];
}
export function hashCodigoRecuperacao(codigo){
  if(typeof codigo!=='string'||codigo.length>64)throw new Error('Código inválido');
  const normalizado=codigo.trim().toUpperCase().replace(/-/g,'');
  if(!/^[0-9A-F]{32}$/.test(normalizado))throw new Error('Código inválido');
  return createHash('sha256').update('amar-angola:mfa:recovery:v1:'+normalizado).digest('hex');
}
