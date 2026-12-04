# Consolidação técnica — 04/12/2026

## Evidências
- Preview privado: commit 98ff2d1c6f834c8f03b394f7e4db048b4cd3b282, deployment dpl_7VBto4BHq6SXeT9QprozMr2n6567, READY. Build 9s, sintaxe aprovada, 17/17 testes (9 autenticação com dependências simuladas, 8 imagens), npm 0 vulnerabilidades detectadas.
- Retestes SQL reversíveis aprovados conforme RETESTES-AUTOMATIZADOS-2026-12-04.md.
- Auditoria Supabase: 8/8 tabelas RLS, sem acesso CRUD anon/authenticated, 11 assinaturas de funções sem EXECUTE anon/authenticated, bucket privado, 0 ERROR/WARN e 8 INFO intencionais.

## Pendências técnicas
- Validar mutações HTTP autenticadas, JWT real, interface de cancelamento, aprovação/ocultação de galeria, paginação e impressão de relatórios. Testes unitários não substituem integração.
- Regularizar três movimentos fictícios e vínculo remanescente com trilha de auditoria; identificar relatório fictício sem apagar evidência. Não executado nesta etapa.
- Backup efetivo e restauração isolada ainda não comprovados.
- Revisar aviso de privacidade e contador de visitas antes de habilitar coleta; tratar eventuais arquivos órfãos.

## Dependências externas
Nome da igreja, CNPJ, titularidade/chave/QR Pix, autorizações escritas de imagem, contato institucional e revisão jurídica. Domínio adiado por decisão do solicitante. Não há nova data de lançamento confirmada.

## Decisão
Manter preview protegido, doações e galeria pública desabilitadas. Não promover produção sem aprovação explícita e resolução dos bloqueios aplicáveis. Lançamento institucional restrito é uma alternativa a avaliar, não uma autorização.
