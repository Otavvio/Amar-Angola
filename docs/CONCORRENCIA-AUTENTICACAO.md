# Concorrência na autenticação

Revisão de 09/12/2026: finalizar_desafio_totp bloqueia primeiro admin_mfa e depois admin_mfa_challenges, consome passo e desafio na mesma transação. A verificação criptográfica é responsabilidade do backend, ainda incompleto. Login convencional consulta enabled_at e depois insere sessão separadamente: existe janela entre consulta e inserção caso MFA seja ativado simultaneamente. Não ativar MFA até eliminar essa janela e impedir emissão por previews antigos.

## Critérios de implementação
Serializar ativação, emissão convencional e emissão MFA por administrador usando a mesma ordem de bloqueio. Vincular sessão MFA ao consumo atômico do desafio e à validação do fator; negar emissão convencional para conta ativa. Revogar sessões anteriores na ativação. Não confiar apenas em controle frontend. Revisar permissões de escrita direta e compatibilidade dos previews antes de migrar.

## Homologação isolada
Testar dois pedidos simultâneos para mesmo desafio, dois desafios com mesmo passo, recuperação de uso único, ativação concorrente com login convencional, falha entre consumo e emissão, expiração durante processamento e revogação. Verificar uma única sessão autorizada quando aplicável e nenhuma emissão sem fator. Usar contas sintéticas e banco isolado; não executar testes de concorrência sobre conta real. Testes ainda não executados.
