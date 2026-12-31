# Recuperação da galeria privada

1. Validar a cópia com node scripts/validar-backup-galeria.mjs DIRETORIO. Conferir manifesto protegido e inventário da origem capturado durante suspensão de mutações.
2. Preparar ambiente Supabase isolado, bucket galeria privado, sem publicação ou integração com produção. Confirmar destino e permissões antes de qualquer upload. Não contratar recursos sem autorização.
3. Restaurar cada objeto pelo cliente Storage autenticado, usando o caminho original do manifesto, sem sobrescrita (upsert false). Validar caminhos, tamanho e MIME conforme configuração do bucket. Não inserir diretamente em storage.objects. Manter arquivos e manifesto em volume criptografado.
4. Baixar novamente cada objeto do destino e comparar SHA-256 e tamanho. Conciliar caminhos com gallery_items restaurada; registrar órfãos e ausências sem exclusão automática.
5. Manter galeria pública desabilitada; revisar autorizações vigentes antes de eventual publicação. Validar acesso privado e rejeição de acesso anônimo com imagens sintéticas.
6. Registrar resultado, duração e divergências. Não promover ambiente nem sobrescrever produção sem aprovação específica.

A recuperação integral em uma instância Storage independente permanece pendente. O manifesto não comprova autenticidade nem completude sozinho. Não usar fotografias reais para testes desnecessários.

## Ensaio local com dados sintéticos — 16/12/2026
O script `scripts/restaurar-backup-galeria-local.mjs` não importa cliente Supabase e não tem upload; valida manifesto, tamanho, SHA-256, chaves portáveis e colisões antes de criar uma pasta nova de recuperação. Não sobrescreve objetos e relê todos os arquivos recuperados para conferir bytes e hashes. Origem, repositório e OneDrive não podem ser destino. Chaves antigas não portáveis permanecem preservadas no manifesto original e exigem revisão antes de recuperar localmente; nunca renomear automaticamente. Limites de validação: 5 MiB por objeto e 16 MiB para o manifesto; cópias maiores precisam de revisão controlada, não devem ser truncadas.

Para reproduzir exclusivamente com objetos fictícios, executar `node --test tests/backup.test.js` (21 testes no total, incluindo 13 novos). Para um ensaio manual já preparado com manifesto sintético válido: `node scripts/restaurar-backup-galeria-local.mjs ORIGEM_SINTETICA PASTA_PAI_EXISTENTE SOMENTE-DADOS-SINTETICOS`. A saída positiva indica destino novo, contagem e conferência local, não restauração no Storage. Em falha durante cópia, a pasta criada pela própria execução é removida. Não utilizar o modo sintético com arquivos reais; o procedimento do Storage real mantém as etapas e autorizações acima.


## Recuperação local privada de objetos reais
O modo `VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL` utiliza a mesma validação e cópia de arquivos, exigindo origem e pasta pai existentes fora de repositórios Git, OneDrive, links/junções e caminhos UNC. Confirmar criptografia, ACL restrita e ausência de alterações concorrentes antes de executar. Não confirma criptografia automaticamente nem autentica origem do manifesto.

```powershell
node scripts/restaurar-backup-galeria-local.mjs ORIGEM_PRIVADA PASTA_PAI_CRIPTOGRAFADA VOLUME-CRIPTOGRAFADO-E-RESTAURACAO-LOCAL
```

A saída `conferencia-local-privada` comprova somente a cópia local e a releitura dos hashes e tamanhos dos objetos do manifesto. Não cria bucket, não altera Supabase, não substitui conciliação com o banco e inventário da origem nem valida RLS do serviço Storage restaurado. Os 24 testes locais usam exclusivamente arquivos sintéticos. Nunca registrar caminhos individuais, dados reais ou credenciais no Git.

## Evidência assistida — 31/12/2026
O operador executou o modo privado no volume criptografado e confirmou a recuperação local com releitura dos hashes; os caminhos do manifesto coincidiram com os registros restaurados. A evidência permanece privada. Nenhuma cópia foi enviada a outra instância Supabase, nenhuma RLS de serviço Storage recuperado foi homologada e a galeria pública permanece bloqueada.
