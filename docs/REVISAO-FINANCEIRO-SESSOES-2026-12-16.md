# Revisão de integridade financeira e sessões — 16/12/2026

Referência anterior: 91836d505b15453032f5f4ad803f81cf670db88e. O conector Supabase continua retornando 28P01 para postgres; não houve alteração no banco nem nas credenciais.

## Correções
- Movimentações: valores JSON que não representam centavos inteiros são rejeitados antes de acessar o banco. A tolerância anterior admitia pequenas frações; mantém o limite de numeric(12,2).
- Logout: exceções na revogação retornam 503, sem confirmar sucesso, emitir cookie de limpeza ou registrar auditoria de sucesso.
- Validação estrita de sessão: somente resposta booleana do RPC é conclusiva. Resposta inesperada não autoriza nem confirma logout.
- 26 casos adicionais na suíte existente; 87 testes de auth/apis executados localmente com mocks e dados fictícios, sem tocar o banco. Build remoto deve executar toda a suíte.

## Limites
- A soma paginada do resumo foi testada com 502 movimentos sintéticos e um mês sem registros, não com dados reais. Paginação por offset sob alterações concorrentes não garante snapshot consistente; avaliar consulta agregada atômica no PostgreSQL após restabelecer acesso e testar isoladamente.
- Os testes de repetição e cancelamento cobrem a resposta da API a resultados simulados do banco, não a atomicidade de RPCs reais.
- Conferência de integridade, sessões, MFA e cópia real continuam bloqueadas pelo 28P01. Não ativar MFA, galeria pública, doações, contador ou lançamento oficial; não contratar plano.
