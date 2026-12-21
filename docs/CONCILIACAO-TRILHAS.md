# Conciliação de trilhas de auditoria

Execute `scripts/reconciliar-trilhas-auditoria.sql` no SQL Editor do ambiente de homologação, após verificar o destino. A consulta retorna somente o nome e a contagem de divergências de oito verificações. Cruza os identificadores dos registros com a trilha de criação, cancelamento, encerramento, consolidação e envio privado; verifica também o motivo/autor do cancelamento e a vigência das contribuições não canceladas.

Resultado esperado: oito linhas com zero divergências. Qualquer resultado diferente exige investigação, não exclusão ou alteração direta de registros. A consulta não demonstra completude de todas as ações históricas, não valida valores financeiros e não substitui backup/restauração nem testes de interface. Preserve as evidências detalhadas em ambiente privado; não publique registros, identificadores, credenciais, imagens ou valores no repositório.

Para a galeria, execute também `sql/reconciliar-galeria.sql` e `scripts/auditar-supabase.sql`. Configure o limite do bucket pelo painel Storage ou SDK autorizado, mantendo o bucket privado e os tipos permitidos. Não altere diretamente as tabelas gerenciadas do Storage.
