# Amar Angola — Backup e recuperação
## Política proposta (pendente de aprovação)
Backup diário e antes de alterações estruturais; retenção inicial de 30 dias, sujeita à política de privacidade. Meta de perda máxima de 24 horas e recuperação em 4 horas, ainda não comprovadas.
## Inventário
- GitHub: código, SQL e documentação; manter histórico e branch protegida.
- Supabase PostgreSQL: admins, admin_sessions, apadrinhamentos, audit_logs, gallery_items, movimentacoes, relatorios_semestrais, stats; incluir funções, triggers, permissões e RLS.
- Storage: copiar os objetos privados da galeria separadamente do banco. Metadados SQL não substituem os arquivos.
- Vercel: registrar deployment READY e nomes/escopos das variáveis, nunca seus valores no Git.
- Upstash: limites temporários podem ser reconstruídos; não são fonte financeira.
## Rotina
1. Conferir plano e disponibilidade de backups em https://supabase.com/dashboard/project/wkvdbtwswnvcakvuvvwg/database/backups.
2. Usar backup gerenciado quando disponível; para cópia independente, usar cliente PostgreSQL compatível com a versão do servidor e conexão segura obtida no painel. Exportar schema public e dados com pg_dump em formato customizado, sem registrar senha no comando ou no histórico. Validar arquivo com pg_restore --list. Verificar dependências e extensões antes de restaurar.
3. Exportar objetos privados por cliente Storage autenticado, preservando caminhos e verificando hashes. Suspender mutações durante a captura coordenada de banco e objetos.
4. Guardar cópias criptografadas fora do repositório e do projeto original, com acesso restrito. Não enviar por WhatsApp, e-mail aberto ou chat. Registrar data UTC, versão do código, contagem de registros e objetos, checksum e resultado.
5. Verificar diariamente a execução e remover cópias vencidas conforme política aprovada.
## Recuperação
- Incidente: bloquear mutações e galeria pública; preservar evidências e registrar horário.
- Falha de código: selecionar deployment READY anterior compatível com o schema. Não promover sem autorização.
- Perda de dados: restaurar primeiro em ambiente isolado, sem acesso público; recuperar schema, dados e objetos; validar referências, totais, auditoria, permissões e RLS.
- Revogar sessões restauradas e rotacionar credenciais quando houver suspeita de comprometimento. Não reativar fotografias com autorizações revogadas.
- Comparar contagens e saldos com manifesto; validar login, relatórios e imagens sintéticas. Só migrar tráfego após aprovação.
## Homologação
Backup real, verificação de integridade e restauração isolada ainda pendentes. Não restaurar sobre a base ativa para testar. Confirmar custos antes de criar ambiente adicional.

## Conferência de 04/12/2026
Inventário somente leitura: admins 1, admin_sessions 9, audit_logs 28, movimentacoes 3, apadrinhamentos 2, relatorios_semestrais 1, gallery_items 0, stats 1, objetos galeria 0. Conciliar registros adicionais antes do lançamento; preservar histórico. Deployment privado READY: https://amar-angola-iugvn3kia-dev-birth.vercel.app/ (67b8ebda34aaf6cf9456bc5d11bf1c4e61097c7c). Inventário não constitui backup. Conector não oferece exportação de backup PostgreSQL nem de objetos; disponibilidade de backup gerenciado deve ser conferida no painel. Não contratar plano, restaurar base ativa ou copiar credenciais para o Git. Upstash gratuito não oferece backup automático; dados temporários de limitação podem ser reconstruídos.

## Conferência de 08/12/2026
Inventário somente leitura: 1 administrador, 9 sessões, 32 auditorias, 3 movimentos históricos, 2 vínculos, 1 relatório, 0 fotos, 1 stats, 0 objetos galeria. Preview READY commit 43237cc6ab14637765670fc53925928098548ceb, https://amar-angola-j7fggm70e-dev-birth.vercel.app/. Consulta Redis backups retornou null, sem cópia verificável. Conector Supabase não disponibiliza exportação de backup; restore_project não é teste de recuperação de dados e não foi chamado. Conferir backup gerenciado no painel; exportação criptografada independente e restauração isolada continuam pendentes. Nenhum dado ou configuração de infraestrutura alterado. Não considerar inventário como backup.

## Inventário atualizado — 09/12/2026
Incluir admin_mfa, admin_mfa_recovery e admin_mfa_challenges no inventário de onze tabelas. Preservar chave MFA separadamente em cofre autorizado quando configurada. Na recuperação invalidar sessões e desafios temporários; preservar consumo de códigos e avaliar revogação dos fatores. Backup real e restauração isolada ainda pendentes.

## Ensaio de recuperação local — 16/12/2026
Referência f17554c50a706597bd8d5dac928bcf0030f484e8. Validamos 21 testes da galeria, 13 novos (dois objetos aninhados e backup vazio recuperados, rejeição de travessia, chave absoluta, barra invertida, nomes reservados, colisões de arquivos/diretórios e caixa, adulteração, destino inseguro, confirmação ausente e chave legada). Os objetos são sintéticos e tiveram hashes conferidos após cópia. A ferramenta não conecta ao Supabase. O pg_dump/pg_restore e PowerShell não estavam disponíveis no ambiente de execução; não foi realizado dump PostgreSQL, restauração PostgreSQL nem backup de dados reais. A auditoria remota continua pendente. O manifesto comprova integridade da cópia, não autenticidade ou completude da origem. Não considerar esse ensaio como backup real.


## Conferência de integridade do banco — 18/12/2026
Metadados do projeto retornaram ACTIVE_HEALTHY; advisor de segurança informou hibernação; listagem de tabelas retornou timeout. Sem consulta de dados, sem reset de senha e sem alteração de plano. Não há pg_dump/pg_restore instalados aqui; exportação real continua pendente.

`manifesto-integridade-banco.sql` usa transação read-only, snapshot consistente na própria consulta, UTC e SHA-256 agregado por tabela (11 tabelas base). Capturar manifesto e dump com mutações suspensas; a consulta não sincroniza sozinha o snapshot do pg_dump. Guardar somente em volume privado criptografado, fora do Git; hashes e contagens são informação interna e não autenticam origem. Exportar o valor JSON da coluna manifesto para `origem.json`, e executar no destino restaurado, antes da revogação das sessões, para `destino.json`. Comparar via `node scripts/comparar-manifestos-banco.mjs origem.json destino.json`. Ausências, divergências e tabelas extras bloqueiam o aceite; se houver novas tabelas (por exemplo futuras propostas MFA), atualizar a cobertura antes do backup. Verificar ACL, RLS, catálogo, objetos e restauração separadamente. A agregação usa memória proporcional ao total de hashes; validar capacidade antes de usar em volumes grandes. Cinco grupos PostgreSQL 17.12 descartável e cinco testes Node aprovados; não foi realizado dump/restauração real.


## Ensaio nativo concluído — 18/12/2026
Cliente PostgreSQL 17.12 do repositório Debian, índice InRelease com assinaturas verificadas pelas chaves de arquivo Debian locais, checksum SHA-256 do índice e do pacote conferidos (pacote 17.12-0+deb13u1, SHA256 53466b127f3f6e95c7a30352db7fcdd7b83d2143a03efbdcd005032b5047aa83). Ensaio `scripts/testes-dump-restauracao-isolado.mjs`: 21 DDL, 11 tabelas não vazias sintéticas, pg_dump custom 62319 bytes no último ensaio, catálogo e checksum conferidos, pg_restore transacional em outro banco, 11/11 manifestos iguais, auditoria RLS/permissões/funções igual, revogação pós-restauração apenas no destino. Cinco grupos aprovados. Corrigidos dois problemas observados: schema public existente no destino e extensão pgcrypto omitida pelo filtro --schema=public. Backup inclui --extension=pgcrypto; confirmar no catálogo real localização e demais dependências, preparar schema de extensão se necessário. SQL de preparação exige cluster descartável nomeado, loopback e prefixo do banco; DROP RESTRICT (sem CASCADE) só após confirmar destino. Scripts PowerShell ajustados, mas não executados neste ambiente Linux sem PowerShell. Dump sintético apagado após ensaio. Storage real, banco real e exportação criptografada real continuam pendentes. Consulta get_issues Supabase informou todas as verificações indisponíveis por hibernação; lista vazia NÃO significa ausência de problemas.


## Ensaio com schema de extensão externo — 22/12/2026
O filtro `--schema=public --extension=pgcrypto` inclui a extensão, mas não necessariamente cria seu schema externo. O preparador de restauração descartável agora cria `extensions` caso necessário e recusa pgcrypto preexistente no destino, para não mascarar divergência com `CREATE EXTENSION IF NOT EXISTS`. O ensaio nativo reproduz a instalação em `extensions`, rejeita destino com extensão prévia, restaura e verifica o schema da extensão e os 11 manifestos. PostgreSQL 17.12; cliente Debian verificado contra índice assinado e SHA-256. Cinco grupos aprovados com dados sintéticos (incluindo todas as verificações anteriores). Nenhum dump de dados reais, nenhuma alteração no Supabase. A restauração PowerShell não foi executada; o SQL de preparação foi executado pelo ensaio nativo local. Antes de restaurar uma cópia real, revisar dependências, schema das extensões e rol de permissões do ambiente de origem. Destino criptografado, mutações suspensas e credenciais privadas continuam obrigatórios.


## Proteções do script PowerShell — 22/12/2026
A exportação requer `-Confirmacao VOLUME-CRIPTOGRAFADO-E-MUTACOES-SUSPENSAS`, pasta existente fora de qualquer repositório Git/OneDrive, sem links ou junções, e conexão direta ao projeto ou session pooler do projeto (porta 5432). Não usar pooler transacional na porta 6543. O script não detecta criptografia nem garante suspensão de mutações: confirme ambas antes de executar. A senha é solicitada pelo cliente PostgreSQL, sem parâmetro de senha ou variável PGPASSWORD; configure previamente a CA confiável para `verify-full` conforme documentação do provedor. Não utilize comandos, caminhos ou dados fictícios como evidência de backup real. O checksum é publicado ao lado do dump, apenas depois de validar o catálogo. Mantenha ambos no armazenamento privado criptografado.

Exemplo de execução PowerShell (substitua a pasta pelo volume criptografado real e confira host/usuário no painel; não cole credenciais):

```powershell
.\scripts\backup-banco.ps1 -DbHost 'db.wkvdbtwswnvcakvuvvwg.supabase.co' -DbUser 'postgres' -Destino 'D:\BackupPrivado\AmarAngola' -Confirmacao 'VOLUME-CRIPTOGRAFADO-E-MUTACOES-SUSPENSAS'
```

O teste `node --test scripts/testes-backup-powershell.mjs` em POSIX com PowerShell 7 verifica cinco grupos, usando executáveis PostgreSQL simulados e dados sintéticos. A validação de checksum/catálogo e o script `restaurar-backup-local.ps1` também foram executados com PowerShell 7.7.1 e ferramentas PostgreSQL 17.12 reais em cluster local descartável, recuperando registros sintéticos e pgcrypto no schema extensions. Não foi testado no Windows nativo nem realizada exportação do banco ativo. A execução real permanece pendente.


## Proteção do destino dos arquivos da galeria — 30/12/2026
O script `backup-galeria.mjs` usa a raiz do repositório calculada a partir do próprio arquivo, independentemente do diretório de execução. Rejeita destino ausente, arquivo, raiz, OneDrive, repositório Git (inclusive outro checkout), links/junções no caminho e caminhos UNC. A confirmação `VOLUME-CRIPTOGRAFADO` continua exigida, mas não prova criptografia ou ACL; o operador deve verificar ambas e suspender mutações. Cinco grupos de testes locais aprovados sem conexão com Storage. A exportação real da galeria permanece pendente.


## Homologação assistida de recuperação local real — 30–31/12/2026
O responsável executou a exportação do recorte `public` e pgcrypto pelo PostgreSQL 17.12 em Windows, com TLS verify-full e destino fora do Git/OneDrive em volume BitLocker totalmente criptografado. As saídas de terminal fornecidas demonstram pg_dump, catálogo e SHA-256 conferidos; o Storage privado foi exportado separadamente e teve os hashes verificados. Nenhum arquivo de backup, credencial, manifesto privado ou fotografia foi enviado ao repositório.

O ensaio de recuperação nativo usou binários oficiais 17.12 com checksum do fornecedor conferido, cluster descartável com loopback e identidade verificada. A primeira tentativa exigiu o papel adicional dashboard_user, criado localmente como NOLOGIN; a restauração transacional subsequente concluiu. A comparação dos manifestos confirmou 11/11 tabelas, 11/11 RLS, ausência de privilégios indevidos de anon/authenticated nas tabelas e 9/9 funções críticas com permissões esperadas. Sessões e desafios restaurados foram revogados apenas no laboratório, depois da comparação. Os objetos privados foram recuperados localmente no volume criptografado, com releitura e hashes, e a conciliação dos caminhos com o banco recuperado não apontou divergências.

Evidência: saídas reportadas pelo operador; não houve acesso remoto aos arquivos locais pelo assistente. Escopo: dados da aplicação e cópia local do Storage, não recuperação integral da plataforma Supabase nem reconstituição de todas as configurações gerenciadas. Encerrar o serviço local após o ensaio, manter evidências privadas, planejar cópia criptografada independente (outro dispositivo/local), política de retenção, periodicidade, recuperação em instância Storage autorizada e aferição formal de RPO/RTO. Não publicar nem alterar plano automaticamente.


## Rotina operacional proposta e segunda cópia — 02/01/2027
- Executar diariamente quando houver dados operacionais e antes de migrações, sempre em janela sem mutações no banco/Storage; se não houver alterações, documentar a conferência. Não automatizar credenciais nem eliminar backups sem política aprovada. Retenção inicial proposta: 30 dias, com revisão de privacidade pelo responsável. Meta proposta RPO 24h/RTO 4h ainda não aferida.
- A cada captura, criar uma pasta nova no volume privado criptografado. Executar os scripts de dump, validação do catálogo/checksum, manifesto SQL da origem e exportação/validação da galeria. Não usar pastas de tentativas incompletas. Registrar horário e versão do código em controle privado, sem dados ou segredos em logs públicos.
- Copiar o conjunto validado para outro dispositivo físico protegido por criptografia, com ACL restrita, preferencialmente desconectado fora da janela de backup. Não usar uma segunda partição do mesmo disco como única redundância. No Windows, verificar `Get-BitLockerVolume` (FullyEncrypted, On, 100%) e `Get-Partition -DriveLetter <letra> | Select-Object DiskNumber, DriveLetter` para distinguir discos. A última conferência do operador indicou C: criptografado e D: não criptografado; não usar D: nesse estado. A ferramenta não detecta BitLocker, ACL ou independência física: verificar antes de copiar.
- Selecionar explicitamente o dump e a galeria concluída na mesma captura. Exemplo (execute somente após preparar uma pasta já existente em outro dispositivo criptografado; informe os nomes existentes na captura validada):

```powershell
$origem = (Read-Host "Pasta da captura validada").Trim('"')
$destino = (Read-Host "Pasta existente em outro dispositivo criptografado").Trim('"')
$dump = Read-Host "Nome exato do dump"
$galeria = Read-Host "Nome exato da pasta da galeria concluida"
node scripts/copiar-backup-independente.mjs "$origem" "$destino" "$dump" "$galeria" "DOIS-DISPOSITIVOS-CRIPTOGRAFADOS"
```

- O script exige confirmação, caminhos externos ao Git/OneDrive, rejeita links/junções e origem/destino aninhados; no Windows exige letras de volume distintas (isso não prova discos distintos). Verifica SHA-256, nomes, manifesto do banco e contagem de objetos versus gallery_items, manifesto e hashes da galeria; copia apenas o conjunto selecionado, sem sobrescrever. Revalida arquivos na segunda mídia e cria `COPIA-VALIDADA.json` somente ao completar. Diretório sem marcador nunca é cópia aceita; manter protegido até revisão. Não imprime dados, hashes ou credenciais. A igualdade da contagem não comprova igualdade de caminhos, completude da origem nem integridade contra adulteração conjunta de dados e manifestos.
- A validação do catálogo PostgreSQL continua realizada separadamente por `validar-backup.ps1` (executar também na cópia independente). A cópia local não demonstra recuperação integral da plataforma nem substitui ensaio real de restauração; ensaiar periodicamente em laboratório privado, com revogação de sessões só no destino e conciliação de caminhos. Refazer captura atualizada antes de lançamento, pois o conjunto de 30/12 precede parte da homologação.
- Se não houver segundo dispositivo independente criptografado, registrar pendência; não copiar para volume desprotegido ou enviar dados ao assistente. Não contratar serviços, alterar plano ou liberar produção.
- Ensaio automatizado da ferramenta: seis cenários sintéticos em Node no Linux, incluindo seleção, cópias sucessivas, adulteração, manifesto incompleto, destino inseguro e link. A execução nativa Windows e a segunda cópia real ainda dependem do operador.
