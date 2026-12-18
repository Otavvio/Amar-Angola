# Contrato proposto de autenticação MFA

Estado: especificação, não endpoint implantado. Manter MFA desativado até homologação e restrição de versões antigas.

POST /api/login: 200 {ok:true} somente após sessão convencional; 202 {mfa_required:true,challenge:string} sem cookie para conta MFA. Desafio opaco de 64 caracteres hexadecimais, validade máxima de cinco minutos. Não persistir em localStorage, URL ou logs.

POST /api/mfa/validar (proposto): JSON {challenge,code}; code string de seis dígitos. Validar origem, formato e limites por desafio e conta; falhar fechado em indisponibilidade. Consultar desafio pelo hash, obter conta e segredo cifrado, validar TOTP por biblioteca mantida, consumir passo e desafio e criar sessão em transação única com bloqueio da conta. A função existente finalizar_desafio_totp ainda não cria sessão; precisa revisão antes de uso. Emitir cookie somente após commit. 200 {ok:true}; 400 formato inválido; 401 desafio/código inválido ou expirado (mensagem genérica); 429 limite; 503 indisponibilidade. Cache-Control no-store.

Interface: manter desafio somente em memória, limpar ao cancelar/recarregar ou concluir, campo autocomplete one-time-code e inputmode numeric, preservar zeros iniciais, impedir envio duplicado. Após sucesso consultar /api/session; não presumir sessão. Em expiração reiniciar login. Não registrar código ou desafio.

Recuperação e cadastro terão contratos próprios; exigir reautenticação, revogação de sessões e consumo atômico. Não ativar formulário de produção antes do endpoint, chave, testes concorrentes e isolamento de previews antigos.

Aceitação: código válido, inválido, expirado, replay, concorrência, falha Redis/banco, origem externa, sessão ausente antes do segundo fator e revogação. Testes com dados sintéticos em ambiente isolado.


Atualização 16/12/2026: a função isolada `validarPassoTotp(segredo, codigo, timestampMs)` retorna passo absoluto ou null, com janela ±1. O servidor deve fornecer seu próprio relógio; se null, rejeitar. A RPC transacional deverá validar o passo e impedir replay mesmo sob concorrência. Não usar este helper isoladamente como autorização. Não há integração ao endpoint nem ativação nesta revisão.


Protótipo isolado em `lib/mfa-fluxo-isolado.js`: recebe dependências privadas do servidor; resposta interna 200 contém apenas adminId e sid após retorno UUID da RPC; 400/401/429/503 não contêm sessão. Erro ambíguo nunca dispara uma segunda RPC. A resposta interna não deve ser serializada ao navegador. Nenhum endpoint foi conectado; manter 503 na rota MFA até homologação da proposta de serialização e dos demais controles.


Camada de resposta proposta (não conectada): `prepararRespostaMfaIsolada` retorna status, cabeçalhos e corpo. Apenas 200 inclui Set-Cookie e JSON {ok:true}; erros não incluem cookie ou SID. Origem HTTPS explícita, IP de infraestrutura confiável, limites, assinatura pós-commit, auditoria obrigatória e nova conferência da sessão. Em falha de pós-commit com SID conhecido, tentar revogar por SID/conta; se falhar, emitir evento fixo sem dados sensíveis e não afirmar revogação. Em falha ambígua sem SID, não repetir RPC. Janela entre verificação final e recebimento do cookie não substitui validação de sessão a cada requisição.


Cadastro proposto isolado: início exige sessão válida e reautenticação por senha no backend (ainda não conectado), retorna token e URI em resposta no-store após sucesso da RPC; confirmação usa mesma sessão/token, decifra segredo, verifica TOTP, e submete cifra, passo e hashes de dez códigos em transação. Somente após commit confirmado retorna códigos e exige novo login. Não repetir automaticamente em resultado ambíguo; preparar recuperação assistida. Nunca armazenar URI/códigos em log ou storage persistente do navegador. Nenhuma rota ativa nesta revisão.


Recuperação proposta: senha primeiro e desafio vigente, código de recuperação de uso único, limites por desafio/conta/IP. Backend envia apenas hashes à RPC; o SQL consome desafio e código, revoga sessões anteriores, cria sessão e audita. Não desativa MFA. Protótipo retorna apenas identificadores internos após UUID confirmado; emissão de cookie e integração ao endpoint ficam pendentes. Falha ambígua não autoriza repetição ou bypass. Política e ensaio de recuperação assistida ainda pendentes.


Regeneração proposta isolada: sessão válida, senha recente confirmada com bcrypt, novo código TOTP não utilizado, limites por conta e IP no futuro handler. RPC substitui hashes e revoga sessões/desafios em transação; retorna true somente após commit. Códigos entregues uma vez com no-store e novo login obrigatório. Não permitir regeneração usando somente senha ou código de recuperação; sem integração a rota nesta revisão.


Controlador isolado `controlarMfaIsolado(acao,req,deps)` combina as operações. Dependências e ação são exclusivamente do servidor. Cadastro exige senha novamente na confirmação. Sucesso de ativação/regeneração devolve códigos em no-store, cookie de expiração e novo login; login TOTP/recuperação retorna somente {ok:true} com cookie seguro. Erros não retornam sessão nem códigos. Nenhuma rota foi conectada.
