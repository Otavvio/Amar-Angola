import {protegerMutacao} from '../../lib/security.js';
import {validarEntradaMfa} from '../../lib/mfa-validacao.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({erro:'Método não permitido'});
 if(!protegerMutacao(req,res))return;
 if(!validarEntradaMfa(req.body))return res.status(400).json({erro:'Formato inválido'});
 // Bloqueio deliberado: não emitir sessão sem verificação TOTP e transação implantada.
 return res.status(503).json({erro:'Verificação temporariamente indisponível'});
}
