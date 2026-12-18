# DevBirth — Amar Angola | Entrega consolidada para homologação
16/12/2026 — Não equivale a aceite, lançamento ou autorização de operação pública.

## Referência validada antes desta atualização
Branch seguranca-lancamento, commit 9f37e3f6d501bc5d4d2f84e9860898d1bb4f45c6, preview protegido READY https://amar-angola-e3jx5t9d4-dev-birth.vercel.app/. Versão de trabalho: https://amar-angola-git-seguranca-lancamento-dev-birth.vercel.app/. Verificar o SHA correspondente na Vercel antes da homologação manual. A versão de referência tinha 125 testes Node aprovados, npm audit sem vulnerabilidades conhecidas, 21 scripts SQL aplicados em PostgreSQL descartável e 14 grupos de testes SQL aprovados (contagem separada). Auditoria local: 43 OK, 36 REVISAR (rotinas pgcrypto), sem FALHA/AUSENTE. A nova revisão adiciona sete testes de provisionamento administrativo aprovados localmente. Teste adicional em terminal interativo sintético confirmou ausência de eco e bloqueio por divergência de confirmação, sem consulta ao banco. O servidor estático local foi restrito a dist e loopback. O build remoto do commit 1098acd07ea6d195ad53d61446a5e471ea6da555 confirmou 132 testes Node aprovados, zero falhas, zero vulnerabilidades encontradas na instalação e preview READY (https://amar-angola-nm84zktt8-dev-birth.vercel.app/). A proteção SSO foi conferida. A nova revisão inclui guarda preventiva do orçamento de funções em api/ (12/12) e cinco testes de regressão. O build remoto de 774b5d70909bd7b5f253d2f8768b7d5d6f75e619 confirmou 137/137 testes Node, 0 falhas, 0 vulnerabilidades na instalação e 12/12 funções, READY em https://amar-angola-a62mb3kww-dev-birth.vercel.app/. Em nova rodada local de PostgreSQL 17.12, corrigimos delimitador DO inválido do roteiro e reexecutamos 21 DDL e 14 grupos de regressão; oito cenários concorrentes reais foram aprovados, com bloqueio observado por pg_blocking_pids. O preview f17554c50a706597bd8d5dac928bcf0030f484e8 ficou READY (https://amar-angola-m0ljqwced-dev-birth.vercel.app/), 137 testes Node aprovados. Na revisão seguinte foram aprovados 21 testes específicos de backup e recuperação da galeria, incluindo 13 novos, sem consultar serviços reais. O preview 2db2c56399fa087b055e986de77fc71262e7d618 confirmou 150/150 testes Node e 12/12 funções (https://amar-angola-mux4jum09-dev-birth.vercel.app/). Na revisão seguinte, sete testes novos de login passaram localmente; respostas não booleanas dos limitadores ou respostas incompletas do banco falham fechadas, sem cookie. PostgreSQL descartável confirmou novamente 14 grupos SQL e ampliou concorrência a 10 cenários com revogação e expiração durante bloqueio. O preview 58a7e71c0453c6cdaea7d945c2407f7fa637ae76 ficou READY com 157/157 testes Node e 12/12 funções (https://amar-angola-21ncxumpx-dev-birth.vercel.app/). Na revisão seguinte, proposta SQL não aplicada remotamente de serialização da ativação MFA foi testada com 22 DDL, 14 grupos de regressão, 13 cenários concorrentes e três grupos sequenciais adicionais. Na revisão seguinte, 13 testes TOTP passaram localmente, com vetores RFC 6238 e integração criptográfica sintética; npm audit não encontrou vulnerabilidades conhecidas. O helper não participa do login. Em nova revisão, 14 testes de orquestração MFA isolada foram aprovados, incluindo contrato HTTP com SDK Supabase e transporte sintético; não houve consulta remota, conexão ao handler ou emissão de cookie. A revisão anterior 1d5213769c9abe864d58936a545fefa842d7b17b confirmou na Vercel 170/170 testes, 12/12 funções e zero vulnerabilidades conhecidas (https://amar-angola-56r6c4otf-dev-birth.vercel.app/). O conector SQL voltou a retornar 28P01; não foi redefinida a senha do banco.

## Escopo implementado
Site institucional responsivo, política provisória, acesso administrativo, sete módulos: visão geral, doações, apadrinhamentos, despesas, histórico, relatórios e galeria privada. Recebimento público de recursos, galeria pública, contador e MFA incompleto permanecem bloqueados. Sistema é controle interno, não processamento de pagamento nem intermediação de adoção.

## Matriz de evidências e lacunas
| Item | Evidência | Situação |
|---|---|---|
| Código e dependências | Vercel, suíte Node e lockfile | Validado automaticamente |
| Plano e proteção | 12 funções, preview SSO, live=false | Preservados |
| Integridade transacional, RLS e permissões | PostgreSQL local descartável | Validado localmente; remotamente pendente |
| Login, finanças e Storage autenticados | Testes simulados/relatos históricos | Reteste integral manual pendente |
| Concorrência | 13 cenários concorrentes reais (inclui proposta SQL local) em PostgreSQL descartável | Aprovados no recorte; fluxo completo ainda pendente |
| Supabase ativo | Metadados ACTIVE_HEALTHY; SQL 28P01 em 16/12 | Auditoria bloqueada |
| Backup | 21 testes de integridade e recuperação local sintética de objetos | Ensaio local aprovado; exportação real e restauração PostgreSQL/Storage pendentes |
| MFA | SQL de consumo e rollback testado localmente | Proposta de serialização validada localmente; 13 testes TOTP isolados aprovados (OTPAuth 9.6.0); 14 testes de orquestração isolada aprovados; integração ao handler e homologação remota pendentes; desativado |
| Jurídico e operação pública | Informações/documentos pendentes | Não liberados |

## Ordem de conclusão e critério de liberação
1. Restabelecer acesso administrativo ao projeto certo sem compartilhamento de credenciais nem reset precipitado. Executar scripts/auditar-supabase.sql e verificar catálogo, permissões, integridade e reconciliação do Storage.
2. Realizar cópia criptografada de banco e objetos, manifesto, validação e restauração em instância isolada. Não contratar serviços ou modificar produção para teste.
3. Completar cenários de concorrência ainda pendentes em ambiente separado, e retestar login, módulos, relatórios/impressão, galeria privada e responsividade.
4. Confirmar identificação da igreja e representação, CNPJ conforme aplicável, titularidade Pix/QR e procedimento financeiro, autorizações documentadas de imagens, contato institucional e revisão jurídica Brasil/Angola. Domínio adiado. Não inferir aprovação a partir de informação histórica.
5. Preencher termo de aceite somente após evidências e aprovação responsável; lançamento oficial exige autorização explícita separada.

## Índice de entrega
- [Memorial descritivo](ENTREGA-MEMORIAL.md)
- [Relatório técnico preliminar](ENTREGA-RELATORIO-TECNICO.md) (histórico de 08/12; esta consolidação prevalece para estado atual)
- [Manual administrativo](MANUAL-ADMINISTRATIVO.md)
- [Termo de aceite — minuta não assinada](ENTREGA-TERMO-ACEITE.md)
- [Homologação final](HOMOLOGACAO-FINAL.md)
- [Auditoria de continuidade](AUDITORIA-CONTINUIDADE-2026-12-16.md)
- [Revisão financeiro e sessões](REVISAO-FINANCEIRO-SESSOES-2026-12-16.md)
- [Homologação PostgreSQL isolado](HOMOLOGACAO-POSTGRES-ISOLADO-2026-12-16.md)
- [Backup e recuperação](BACKUP-RECUPERACAO.md)
- [Pendências jurídicas](JURIDICO-LANCAMENTO.md)

Parecer: apto à continuidade de homologação restrita, não liberado para produção. Sem garantia absoluta de segurança ou SLA aprovado. Não foi alterado o banco, plano, credenciais ou publicação.

Nota de CI: o preview 82ba55f571c24c2683267e1bc08b96863b7d3ae1 foi rejeitado antes do build por limite de 256 caracteres de buildCommand. A correção transfere a lista completa de testes para npm test, sem reduzir cobertura nem criar funções.

A correção de CI 62c4c92d5408af63ac9b1ae2f4d776266a54f0fa confirmou 184/184 testes, 12/12 funções e zero vulnerabilidades conhecidas, preview protegido READY https://amar-angola-a05pav9ev-dev-birth.vercel.app/. Nova proposta de emissão pós-commit com auditoria e revogação compensatória: 11 testes locais aprovados, dados sintéticos, assinador JWT real, sem conexão às rotas ou ao banco real. A compensação é tentativa, não garantia quando o banco falha. MFA permanece desativado.

Preview protegido 4e826ce94c041827103faac21ad9196d5d05e45f confirmou 195/195 testes, 12/12 funções e zero vulnerabilidades conhecidas (https://amar-angola-jpgl1p3w8-dev-birth.vercel.app/). Nova proposta de cadastro MFA: seis testes Node locais e oito grupos PostgreSQL 17.12 em cluster descartável (10 DDL no recorte); corrida de confirmação, rollback e vínculo de sessão aprovados. Cadastro e geração de recuperação isolados; consumo por código, reautenticação do handler, recuperação assistida e homologação remota pendentes. Não houve ativação, consulta ou mudança no Supabase real.

Atualização 18/12/2026: preview 334a325c60f90553ce50b438cf9de1c60940e4cf READY (201/201 Node; 12/12 funções; https://amar-angola-n1wbwbaha-dev-birth.vercel.app/). Recuperação por código transacional proposta e testada: 7 grupos SQL, 11 DDL no recorte, corrida real e rollback; 6 testes Node locais. Procedimento assistido documentado, não homologado; regeneração, integração HTTP e auditoria remota pendentes. Não foi alterado o banco real.

Atualização 18/12/2026: preview 1ecae9545e9c2de10c2e6ac6d329d24c625e53aa READY com 207/207 Node, 12/12 funções e SSO habilitado (https://amar-angola-nmywg8uzj-dev-birth.vercel.app/). Regeneração proposta: 6 grupos SQL, 12 DDL no recorte, 6 testes Node locais; senha/TOTP/sessão, invalidação e rollback aprovados. Integração HTTP, política assistida, auditoria remota e backup real pendentes. Sem alteração ao Supabase real.

Atualização 18/12/2026: preview de68a256167ad96644f2b59030319e7d619b45d4 READY, 213/213 Node, 12/12 funções, proteção SSO (https://amar-angola-k8762gvns-dev-birth.vercel.app/). Controlador isolado consolida cinco operações MFA, 7 testes Node locais aprovados incluindo ciclo sintético e assinatura real. Sem conexão a rotas ou Supabase real; homologação remota, chaves e controles de infraestrutura, backup e operação assistida pendentes.

Atualização 18/12/2026: preview 218302c831ce4c8e45bd6cb690aa41fee630ba59 READY, 220/220 Node, 12/12 funções e SSO (https://amar-angola-k5kn9g8h7-dev-birth.vercel.app/). Nova verificação Supabase: metadados ACTIVE_HEALTHY, advisor informa hibernação e listagem de tabelas timeout. Manifesto de integridade do banco (11 tabelas base) e comparador validados em cinco grupos SQL e cinco testes Node; sem exportação ou dados reais. Backup e homologação remota continuam bloqueados.

Atualização 18/12/2026: preview 7ef305f599559497bc2ec2f2898becb57bc74bd3 READY, 225/225 Node e 12/12 funções (https://amar-angola-6lbo6o8pe-dev-birth.vercel.app/). Ensaio nativo pg_dump/pg_restore 17.12 em PostgreSQL descartável: 21 DDL, 11/11 manifestos iguais, 5 grupos aprovados; auditoria igual e sessões revogadas apenas no destino. Corrigidos preparo do schema e inclusão de pgcrypto. PowerShell não executado. Verificações Supabase segurança/desempenho/saúde indisponíveis por hibernação; backup real segue pendente.
