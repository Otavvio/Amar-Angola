import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../painel.js',import.meta.url),'utf8');
const extract=prefix=>{const line=source.split('\n').find(l=>l.startsWith(prefix));assert.ok(line,prefix);return line};
const jpeg='data:image/jpeg;base64,';
function setup({size=5000000,type='image/png',width=4000,height=3000,outputs=[jpeg+'AAAA'],duringEncode,authorized=true}={}){
 const file={size,type},dashboard={hidden:false},posts=[],sizes=[],qualities=[];
 let submission,task,closed=0,loaded=0,encodes=0;
 const form={elements:{foto:{files:[file]},autorizacao:{checked:authorized}},addEventListener(event,fn){if(event==='submit')submission=fn},querySelector(){return {}},reset(){this.elements.foto.files=[];this.elements.autorizacao.checked=false}};
 const canvas={width:0,height:0,getContext(){return {fillRect(){},drawImage(){}}},toDataURL(type,q){assert.equal(type,'image/jpeg');sizes.push([this.width,this.height]);qualities.push(q);duringEncode?.({form,dashboard});return outputs[Math.min(encodes++,outputs.length-1)]}};
 const c=vm.createContext({fotoForm:form,$:id=>{assert.equal(id,'dashboard');return dashboard},status:{textContent:''},run:(button,fn)=>{task=fn()},post:async(path,payload)=>posts.push({path,payload}),limparPreview(){},carregarGaleria:async()=>{loaded++},createImageBitmap:async()=>({width,height,close(){closed++}}),document:{createElement(tag){assert.equal(tag,'canvas');return canvas}}});
 vm.runInContext([extract('async function compactarFoto'),extract("fotoForm.addEventListener('submit'")].join('\n'),c);
 return {c,form,dashboard,posts,sizes,qualities,get closed(){return closed},get loaded(){return loaded},submit(){submission({preventDefault(){}});return task}};
}
test('arquivo original de 5 MB segue compactado e autorizado para a API',async()=>{
 const s=setup();await s.submit();assert.equal(s.posts.length,1);assert.equal(s.posts[0].path,'gallery');assert.equal(s.posts[0].payload.nome,'foto.jpg');assert.equal(s.posts[0].payload.autorizacao,true);assert.equal(s.posts[0].payload.base64,jpeg+'AAAA');assert.deepEqual(s.sizes,[[1800,1350]]);assert.equal(s.closed,1);assert.equal(s.loaded,1);
});
test('arquivo acima de 5 MB e formato não permitido não chegam à API',async()=>{
 for(const opts of [{size:5000001},{type:'image/gif'},{size:0}]){const s=setup(opts);await assert.rejects(s.submit(),/5 MB/);assert.equal(s.posts.length,0);assert.equal(s.closed,0)}
});
test('ausência de autorização impede upload',async()=>{
 const s=setup({authorized:false});await assert.rejects(s.submit(),/Confirme a autorização/);assert.equal(s.posts.length,0);
});
test('compactação tenta novamente se JPEG excede o orçamento de base64',async()=>{
 const large=jpeg+'A'.repeat(2700000);const valid=jpeg+'A'.repeat(2600000);
 const s=setup({outputs:[large,valid]});await s.submit();assert.equal(s.posts[0].payload.base64,valid);
 assert.ok(Buffer.from(valid.slice(jpeg.length),'base64').length<=2*1024*1024);assert.deepEqual(s.sizes,[[1800,1350],[1440,1080]]);assert.ok(s.qualities[1]<s.qualities[0]);assert.equal(s.closed,1)
});
test('falha após cinco tentativas não envia e libera bitmap',async()=>{
 const s=setup({outputs:[jpeg+'A'.repeat(2700000)]});await assert.rejects(s.submit(),/compactar/);assert.equal(s.sizes.length,5);assert.equal(s.posts.length,0);assert.equal(s.closed,1)
});
test('imagem acima de 40 megapixels é rejeitada e libera bitmap',async()=>{
 const s=setup({width:8000,height:8000});await assert.rejects(s.submit(),/40 megapixels/);assert.equal(s.posts.length,0);assert.equal(s.closed,1)
});
test('revogação de autorização, troca de arquivo ou saída durante compactação impede envio',async()=>{
 for(const duringEncode of [({form})=>{form.elements.autorizacao.checked=false},({form})=>{form.elements.foto.files=[{size:500,type:'image/jpeg'}]},({dashboard})=>{dashboard.hidden=true}]){
  const s=setup({duringEncode});await assert.rejects(s.submit(),/Seleção ou autorização alterada/);assert.equal(s.posts.length,0);assert.equal(s.closed,1)
 }
});
