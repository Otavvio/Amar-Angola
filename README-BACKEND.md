# Operação técnica — Vercel, Supabase, Upstash

## Ambientes e configuração
Este projeto já possui infraestrutura configurada. Não recriar projetos, não aplicar SQL em massa, não resetar credenciais e não promover produção para fins de teste. Trabalhar na branch seguranca-lancamento e em preview protegido. Preservar plano gratuito.

Usar .env.example apenas como modelo sem segredos. As variáveis SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET, UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN são exclusivas do backend; os valores reais devem permanecer em armazenamento autorizado e no escopo de ambiente da Vercel correspondente. Não copiar segredos em conversas, logs ou Git. GALLERY_ENABLED e VISITS_ENABLED devem permanecer false ou ausentes durante esta homologação. Não habilitar MFA incompleto.

## Banco e galeria
A instalação isolada usa a ordem de SQL documentada em [HOMOLOGACAO-POSTGRES-ISOLADO-2026-12-16.md](docs/HOMOLOGACAO-POSTGRES-ISOLADO-2026-12-16.md). Comparar o catálogo real antes de aplicar qualquer mudança. RLS e privilégios devem negar acesso direto às funções/tabelas administrativas por anon e authenticated. O bucket galeria deve ser **privado**, limite configurado esperado de 5 MiB, somente JPEG/PNG/WebP. Não usar getPublicUrl; a administração usa URL assinada de 300 segundos. O endpoint público permanece bloqueado.

A interface aceita arquivos de até 5 MB (5.000.000 bytes), compacta no navegador e envia JPEG. O backend valida imagem estática de até 2 MiB e 16 megapixels, converte para WebP até 1600 px e remove metadados. Não enviar vídeos ou fotos identificáveis durante testes.

## Administradores
Somente responsável autorizado, após verificar projeto e necessidade da conta. O script não redefine senhas nem substitui contas.

```bash
node --env-file=.env.local scripts/criar-admin.js nome_do_usuario
```

Requer terminal interativo e pede senha sem eco, com confirmação, mínimo 12 caracteres e máximo 72 bytes; não aceita senha por argumentos. Criar conta é operação real de banco, não etapa de homologação automática. Não executar contra o banco ativo para testar. O hash bcrypt é gravado, não a senha. A chave service_role jamais pode chegar ao frontend.

## Validação
- npm ci, npm run check, suíte Node indicada em vercel.json e npm run build.
- npm run dev serve somente dist em loopback, sem backend.
- Em preview protegido, verificar login/logout, idempotência, histórico, relatório, galeria privada e bloqueios de rotas públicas. Usar dados sintéticos, não alterar dados reais.
- Limites de login: 5/min por IP e 10/15 min por conta; indisponibilidade de limitador deve impedir login. Sessão de até oito horas e inatividade de até 30 minutos.
- O limite de doze funções Serverless foi preservado; /api/mfa/validar é reescrita para /api/session e não emite sessão.

## Recuperação
Seguir [BACKUP-RECUPERACAO.md](docs/BACKUP-RECUPERACAO.md) e [RESTAURACAO-ISOLADA.md](docs/RESTAURACAO-ISOLADA.md). Não considerar inventário como backup. A restauração deve ser validada em ambiente isolado e nunca sobre a base ativa.

O erro 28P01 do conector ainda impede auditoria do banco real. Nenhuma documentação constitui autorização de publicação.
