# Validação final — 08/12/2026

## Evidências
- Deploy protegido 09c14810: READY, sintaxe aprovada, 52/52 testes Node, zero falhas, npm reportou zero vulnerabilidades. Aviso não bloqueante cache-dir.
- SQL transacional sob service_role: registro de galeria, rejeição de aprovação sem referência, aprovação com referência fictícia, auditoria, ocultação e exclusão; rollback. Sem upload real de arquivo.
- SQL transacional: vínculo 10/01/2000 a 29/02/2000, contribuição de R$100 em 29/02, seis meses, novo em janeiro, ativo e encerrado em fevereiro, inativo em março, repetição do mesmo ID; rollback.
- Funções de consolidação com execução restrita ao backend. Relatórios antigos preservados.
- Homologação assistida: oito etapas, com ressalvas de evidência. Logout confirmado no banco.

## Limites
Os testes Node usam simulações em parte dos cenários. Não equivalem a teste ponta a ponta autenticado. A aprovação da galeria foi comprovada no banco, não no Storage/interface. Testes anteriores de navegador: sete verificações isoladas efetivamente executadas; seis verificações adicionais relatadas anteriormente não possuem evidência independente de execução. Não contabilizá-las como aprovadas.

## Pendências de entrega
- Validar interface autenticada: seletor por data, relatório novo e impressão, upload/ aprovação/ocultação/exclusão com imagem sem pessoas.
- Backup protegido do banco e Storage, restauração isolada e verificação de integridade. Não restaurar produção para testar.
- Igreja, CNPJ, titularidade e QR Pix, e-mail institucional, autorizações escritas de imagem, aceite e autorização de lançamento. Domínio adiado.
- Manter preview protegido, galeria pública e doações desabilitadas. Nenhuma autorização de publicação pública concedida.
