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
