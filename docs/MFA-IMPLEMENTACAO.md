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
