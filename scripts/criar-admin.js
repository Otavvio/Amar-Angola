// Uso autorizado, em terminal local interativo: node --env-file=.env.local scripts/criar-admin.js <usuario>
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {pathToFileURL} from 'node:url';

export function credenciaisValidas(username,password){
  return typeof username==='string' && username===username.trim() && username.length>0 && username.length<=100
    && typeof password==='string' && password.length>=12 && Buffer.byteLength(password,'utf8')<=72;
}

export async function provisionarAdmin(username,password,{hash,insert}){
  if(!credenciaisValidas(username,password))throw Error('Credenciais inválidas');
  const password_hash=await hash(password,12);
  const {error}=await insert({username,password_hash});
  if(error)throw Error('Não foi possível criar o administrador');
}

async function senhaOculta(label){
  if(!process.stdin.isTTY || !process.stdout.isTTY)throw Error('Terminal interativo obrigatório');
  const output=new Writable({write(_chunk,_encoding,callback){callback()}});
  const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
  const abort=new AbortController();
  rl.once('SIGINT',()=>abort.abort());
  rl.once('close',()=>abort.abort());
  process.stdout.write(label);
  try{return await rl.question('',{signal:abort.signal})}
  finally{rl.close();process.stdout.write('\n')}
}

async function main(){
  if(process.argv.length!==3 || !process.stdin.isTTY || !process.stdout.isTTY){
    throw Error('Uso em terminal interativo: node --env-file=.env.local scripts/criar-admin.js <usuario>. Não informe senha por argumento.');
  }
  const username=process.argv[2];
  if(!username || username!==username.trim() || username.length>100)throw Error('Usuário inválido');
  if(!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Configuração do Supabase ausente');
  const password=await senhaOculta('Nova senha (mínimo 12 caracteres, máximo 72 bytes): ');
  if(!credenciaisValidas(username,password))throw Error('Credenciais inválidas');
  if(password!==await senhaOculta('Confirme a senha: '))throw Error('Senhas divergentes');
  const {default:bcrypt}=await import('bcryptjs');
  const {createClient}=await import('@supabase/supabase-js');
  const supabase=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  await provisionarAdmin(username,password,{hash:(v,c)=>bcrypt.hash(v,c),insert:v=>supabase.from('admins').insert(v)});
  console.log('Administrador criado com sucesso.');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  main().catch(()=>{console.error('Criação não concluída. Confira o usuário, configuração e terminal interativo; nunca informe a senha por argumento.');process.exitCode=1});
}
