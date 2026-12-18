# MFA — procedimento de recuperação assistida (proposta, não autorizado para operação)

18/12/2026. MFA continua desativado. Não implementar bypass público, não enviar códigos por WhatsApp ou e-mail, não solicitar segredos do autenticador.

## Código disponível
- Reautenticar com senha e obter desafio temporário; usar um código de recuperação.
- Após confirmação, todas as sessões anteriores e outros desafios da conta são invalidados; o fator não é desativado. O código consumido não é recuperável.
- Confirmar se a sessão funciona e revisar o acesso. Regeneração de códigos exige fluxo separado com fator e senha recentes; proposta SQL e helper agora testados isoladamente, rota e homologação remota pendentes.

## Sem códigos ou retorno ambíguo na ativação
- Não repetir automaticamente a mutação e não presumir sucesso ou falha. Interromper a operação e registrar apenas hora, tipo de incidente e identificador interno restrito; sem segredos, senha, código, URI ou chave.
- Acionar responsável autorizado pelo projeto usando canal previamente verificado. Confirmar identidade por evidências independentes, com segunda aprovação de pessoa autorizada; a política de responsáveis e canais ainda precisa ser definida.
- Obter backup verificado antes de alteração administrativa. Conferir status do fator, sessão e auditoria por acesso administrativo segregado. Se a integridade não puder ser verificada, manter acesso bloqueado.
- Qualquer redefinição assistida exige autorização explícita, procedimento transacional homologado, revogação total de sessões/desafios/códigos antigos, novo cadastro seguro e auditoria. Não há rotina de redefinição disponível nesta revisão.
- Testar a recuperação assistida e documentar os aprovadores antes da primeira ativação real.

## Critérios de liberação
Reautenticação de cadastro e recuperação, entrega única de códigos, integração com origem/IP e cookie, SQL remoto homologado, restauração verificada, ensaio de perda da resposta de commit e aprovação da política de responsáveis. Até lá, nenhuma ativação.
