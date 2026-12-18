// Compara manifestos privados gerados por manifesto-integridade-banco.sql.
// Não imprime hashes, totais, caminhos ou registros.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const nomes=['admins','admin_sessions','stats','gallery_items','audit_logs','apadrinhamentos','movimentacoes','relatorios_semestrais','admin_mfa','admin_mfa_recovery','admin_mfa_challenges'];
const objeto=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function validar(m){
 if(!objeto(m)||m.versao!==1||!objeto(m.tabelas)||!Array.isArray(m.tabelas_nao_cobertas)||
    m.tabelas_nao_cobertas.length!==0||Object.keys(m.tabelas).length!==nomes.length)throw Error('Manifesto incompleto ou schema não coberto');
 for(const k of nomes){
  const v=m.tabelas[k];
  if(!Object.hasOwn(m.tabelas,k)||!objeto(v)||typeof v.quantidade!=='string'||!/^(0|[1-9][0-9]*)$/.test(v.quantidade)||
    typeof v.sha256!=='string'||!/^[0-9a-f]{64}$/.test(v.sha256))throw Error('Manifesto inválido');
 }
}
export function compararManifestosBanco(origem,destino){
 validar(origem);validar(destino);
 const divergencias=nomes.filter(k=>origem.tabelas[k].quantidade!==destino.tabelas[k].quantidade||
  origem.tabelas[k].sha256!==destino.tabelas[k].sha256);
 return {ok:divergencias.length===0,divergencias};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==4)throw Error('Uso inválido');
  const [a,b]=await Promise.all(process.argv.slice(2).map(async p=>JSON.parse(await readFile(p,'utf8'))));
  const r=compararManifestosBanco(a,b);
  console.log(r.ok?'Manifestos coincidem (11 tabelas). Auditoria/restauração ainda exigem validação.':'Divergências: '+r.divergencias.join(', '));
  if(!r.ok)process.exitCode=1;
 }catch{console.error('Não foi possível validar os manifestos. Verifique formato, versão, cobertura e acesso.');process.exitCode=1;}
}
