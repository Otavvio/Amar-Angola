import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

function chave(){
  const value=process.env.MFA_ENCRYPTION_KEY;
  if(typeof value!=='string'||!/^[a-fA-F0-9]{64}$/.test(value)) throw new Error('Chave MFA indisponível');
  return Buffer.from(value,'hex');
}
function contexto(adminId){
  if(typeof adminId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId)) throw new Error('Identificador inválido');
  return Buffer.from('amar-angola:mfa:v1:'+adminId.toLowerCase());
}
export function criptografarSegredo(secret,adminId){
  if(typeof secret!=='string'||!/^[A-Z2-7]{16,128}$/.test(secret)) throw new Error('Segredo MFA inválido');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',chave(),iv);
  cipher.setAAD(contexto(adminId));
  const encrypted=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return ['v1',iv.toString('hex'),cipher.getAuthTag().toString('hex'),encrypted.toString('hex')].join('.');
}
export function descriptografarSegredo(value,adminId){
  if(typeof value!=='string'||!/^v1\.[0-9a-f]{24}\.[0-9a-f]{32}\.(?:[0-9a-f]{2}){16,128}$/.test(value)) throw new Error('Formato MFA inválido');
  const [,iv,tag,encrypted]=value.split('.');
  const decipher=createDecipheriv('aes-256-gcm',chave(),Buffer.from(iv,'hex'));
  decipher.setAAD(contexto(adminId));
  decipher.setAuthTag(Buffer.from(tag,'hex'));
  const secret=Buffer.concat([decipher.update(Buffer.from(encrypted,'hex')),decipher.final()]).toString('utf8');
  if(!/^[A-Z2-7]{16,128}$/.test(secret)) throw new Error('Segredo MFA inválido');
  return secret;
}
