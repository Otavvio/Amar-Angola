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
