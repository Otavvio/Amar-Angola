# MFA — plano de implementação

Estado: não implementado nem ativado.

Preferir biblioteca TOTP mantida e auditada, RFC 6238, códigos de seis dígitos, intervalo de 30 segundos. Não implementar criptografia própria. Segredo individual criptografado com AEAD e chave independente da sessão, armazenada como variável sensível. Nunca registrar segredo, QR ou código em logs. Cadastro exige senha recente, confirmação do primeiro código e recuperação preparada. Desafio temporário separado da sessão administrativa, validade máxima de cinco minutos, vinculado à conta e consumido atomicamente. Limitar tentativas por conta e desafio. Rejeitar reutilização de passo TOTP por atualização atômica. Códigos de recuperação aleatórios, de uso único, armazenados como hashes; regeneração invalida anteriores. Revogar sessões anteriores na ativação, desativação ou recuperação. Não permitir desativação apenas com sessão existente. Recuperação administrativa documentada, sem bypass público. Migração inicialmente compatível com contas existentes, ativação assistida antes de exigir MFA. Nenhuma alteração em credenciais existentes nesta etapa.

## Aceite
- Senha correta sem segundo fator não libera sessão para conta habilitada.
- Código incorreto, expirado, repetido ou desafio de outra conta é rejeitado.
- Corrida de requisições não permite reutilização.
- Falha de Redis/banco bloqueia autenticação.
- Recuperação funciona uma vez; revogação confirmada.
- QR e segredos não aparecem em logs ou respostas públicas.
- Testar em ambiente isolado antes de ativar conta real.

## Estado atualizado — 09/12/2026
Estrutura SQL, criptografia AES-GCM, geração de recuperação, desafios e bloqueio inicial de sessão implementados. TOTP, endpoint de segundo fator, interface, chave de ambiente, concorrência e ativação pendentes. Não ativar contas. Última suíte confirmada: 70 testes.


## Validação criptográfica isolada — 16/12/2026
`lib/mfa-totp.js` usa OTPAuth 9.6.0 fixado no lockfile, SHA1, seis dígitos e período de 30 s, com janela de ±1 passo. Aceita apenas Base32 canônico sem padding com pelo menos 16 bytes; o relógio deve ser fornecido pelo servidor. Retorna o passo absoluto (inclusive zero) ou null, não uma sessão. 13 testes locais aprovados: seis vetores RFC 6238 adaptados para seis dígitos, fronteiras, expiração, formato, conta distinta e decifragem sintética vinculada à conta. npm audit sem vulnerabilidades conhecidas. A biblioteca não garante consumo único: a RPC de consumo atômico deve verificar desafio, passo e revogação. Sem integração ao handler, configuração de chave real ou ativação MFA. Proposta de serialização SQL permanece sem aplicação remota.


## Orquestração isolada — 16/12/2026
`lib/mfa-fluxo-isolado.js` encadeia validação de entrada, limites por desafio/conta, consulta vinculada ao hash, decifragem por conta, TOTP e RPC `criar_sessao_totp`. Retorna somente status e, no sucesso, identificadores internos; não assina JWT, não emite cookie, não se conecta às rotas. 14 novos testes aprovados localmente (12 cenários com dependências simuladas e 2 com SDK real/transporte HTTP sintético, incluindo POST sem repetição após 503). A disputa simulada não substitui a homologação concorrente real do SQL. O fluxo depende da proposta SQL de serialização e de sua verificação remota; não usar com versões anteriores. Antes de conectar ao handler: verificar proteção de origem, limite de IP, configuração de chaves, emissão de cookie pós-commit, auditoria sem segredos e revogação/expiração. Nenhuma consulta ao Supabase real nesta rodada.


## Emissão e revogação compensatória isoladas — 16/12/2026
`lib/mfa-emissao-isolada.js` prepara uma resposta HTTP sem conectar rotas: método POST, origem HTTPS configurada, IP obtido de infraestrutura confiável, limite IP estrito, pré-checagem de chave (32 bytes, não certifica entropia), orquestrador anterior e consulta de conta. Assinador real exercitado em teste com JWT HS256 e cookie HttpOnly, Secure, SameSite=Strict; auditoria obrigatória sem segredo ou desafio, e validação de sessão ativa após a auditoria. Falha após SID confirmado tenta revogação por SID e administrador, sem entregar cookie; falha de compensação gera evento fixo, não prova revogação. Uma sessão pode ser revogada após a última checagem; cada requisição protegida ainda deve consultar o banco. Se o commit da RPC tiver resposta ambígua, não há SID conhecido para compensar, exigindo procedimento operacional de limpeza. 11 novos testes locais com banco e limitadores sintéticos, assinatura real. Nenhum serviço real consultado, nenhum cookie emitido em rota, nenhuma ativação. Antes da integração: homologar proposta SQL remota, cadastro/recuperação, origem e IP confiável na Vercel, chaves, auditoria, versões antigas e testes de ponta a ponta.


## Proposta de cadastro e códigos de recuperação — 16/12/2026
`sql/mfa-cadastro-proposta.sql`: cadastro pendente privado/RLS, vinculado à conta, sessão e hash de token específico, validade cinco minutos, substituição invalida o anterior. Confirmação compara cifra exata, passo TOTP e dez hashes distintos; ativa fator, revoga sessões via trigger da proposta anterior, substitui recuperação e audita em transação única. O backend confiável ainda precisa verificar senha recente, sessão, origem e limites de tentativa; não é comprovado pelo SQL. `lib/mfa-cadastro-isolado.js`: segredo aleatório de 20 bytes via OTPAuth, URI apenas após confirmação de início, dez códigos em claro somente após retorno booleano true da ativação. Sem rota, sem configuração real, sem exposição de códigos em logs. Se a confirmação for ambígua após commit, a conta pode estar ativada sem que os códigos tenham sido entregues; é obrigatório fluxo operacional de recuperação assistida e teste antes de ativar. A recuperação por código ainda requer integração transacional com desafio de login. 6 testes Node aprovados; PostgreSQL 17.12 descartável, 10 DDL no recorte e 8 grupos aprovados, incluindo corrida observada por pg_blocking_pids, rollback após auditoria e privilégios. Roteiro `scripts/testes-cadastro-mfa-isolado.mjs` exige pacote pg separado, cluster local descartável com identidade fixa; não executar no banco real. Nenhuma migração remota.


## Recuperação por código — 18/12/2026
`sql/mfa-recuperacao-proposta.sql` consome código e desafio em transação única, revoga sessões anteriores e demais desafios, cria sessão e audita sem dados secretos; fator permanece ativo. 7 grupos SQL (11 DDL no recorte), concorrência observada e rollback integral após falha de auditoria. `lib/mfa-recuperacao-isolada.js` usa hashes, limites por conta/desafio e retorno UUID; seis testes Node locais. Sem rota, sem cookie, sem consulta ou migração real. A camada de emissão, origem/IP, reautenticação, regeneração dos códigos e procedimento de perda total devem ser homologados antes de ativar. Ver [recuperação assistida](MFA-RECUPERACAO-ASSISTIDA.md).


## Regeneração de códigos — 18/12/2026
Proposta isolada `sql/mfa-regeneracao-proposta.sql` verifica sessão vigente, fator ativo e cifra exata, consome um passo TOTP novo, substitui dez hashes distintos (sem reutilizar os anteriores), revoga sessões e desafios, audita sem segredos. 6 grupos PostgreSQL aprovados (12 DDL no recorte), incluindo rollback, concorrência observada e uso do novo código. `lib/mfa-regeneracao-isolada.js` verifica sessão, limite por conta, senha via bcrypt e TOTP; entrega os códigos somente após retorno true. Se login usou o passo atual, aguardar o próximo passo. O SQL confia na reautenticação do backend; alterações de senha devem revogar sessões e devem ser homologadas junto ao fluxo. 6 testes Node aprovados. Não há rota, nem ativação ou aplicação remota. Em resposta ambígua pós-commit, não repetir; aplicar procedimento assistido após autorização e homologação.


## Controlador integrado isolado — 18/12/2026
`lib/mfa-controlador-isolado.js` consolida cinco operações propostas: TOTP, recuperação, início/confirmação de cadastro e regeneração. A ação vem do roteamento privado, não do corpo; origem HTTPS explícita, limite de IP confiável, sessão estrita e senha revalidada nas duas etapas de cadastro. Regeneração usa helper anterior; ativação/regeneração limpam cookie somente após retorno confirmado, com validação prévia do cookie de expiração. Login emite cookie depois da transação e auditoria; recuperação tem evento distinto. 7 testes locais aprovados, incluindo ciclo sintético completo e seleção de TOTP; banco/limites simulados, bcrypt/OTPAuth/JWT reais. Não há importação pelas rotas /api, nenhuma migração, nem configuração real. Antes de ativar: verificar origem e IP da infraestrutura Vercel, chave/configuração, SQL remoto, política de recuperação assistida, revogação em mudanças de senha, versões antigas, rollback e testes de ponta a ponta.
