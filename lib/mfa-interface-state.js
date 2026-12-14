// Componente ainda não conectado ao painel.
export function criarEstadoMfa(agora=Date.now){
 let token=null,expira=0;
 function limpar(){token=null;expira=0;}
 return Object.freeze({
 iniciar(valor){
  limpar();
  if(typeof valor!=='string'||!/^[0-9a-f]{64}$/.test(valor))throw new Error('Desafio inválido');
  token=valor;expira=agora()+300000;
 },
 obter(){
  if(!token||agora()>=expira){limpar();return null;}
  return token;
 },
 cancelar:limpar
 });
}
