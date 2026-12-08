# Validação pré-lançamento — 08/12/2026

## Evidência atual
Preview privado READY dpl_HGkjD6RdXgAdyq7VR3cNb3KPPX3M, commit f00061183834f7e7a62afc7659bf7bd6b9f5aa19. Build 13s, sintaxe aprovada, 17 testes aprovados, 0 falhas, npm 0 vulnerabilidades detectadas. SQL somente leitura: 0 movimentos vigentes, 3 cancelados, 0 vínculos abertos, 0 fotos, 0 objetos, 0 sessões ativas. Auditoria anterior de 08/12: 8 tabelas RLS, 0 grants CRUD públicos, 0 funções executáveis por anon/authenticated, bucket privado, 0 ERROR/WARN, 8 INFO intencionais.

## Escopo e limites
Homologação assistida anterior: navegação, responsividade, login e módulos financeiros. Retestes SQL reversíveis e testes unitários de autenticação e imagens aprovados. Não houve nova navegação autenticada nesta etapa. Permanecem pendentes integração HTTP autenticada, aprovação/ocultação de imagens, impressão e paginação dos relatórios, backup efetivo e restauração isolada. Relatório fictício identificado por UUID no frontend, impressão ainda não validada. Aviso de privacidade provisório.

## Decisão de liberação
NÃO LIBERAR produção nesta etapa. Manter preview protegido, Pix, galeria pública e contador de visitas desabilitados. Confirmar nome da igreja, CNPJ, titularidade e QR Pix, autorizações escritas, contato institucional e revisão jurídica. Domínio adiado. Lançamento institucional restrito pode ser avaliado após resolução dos bloqueios aplicáveis e autorização explícita. Nenhuma data nova confirmada. Nenhuma alteração de dados ou configuração nesta etapa.
