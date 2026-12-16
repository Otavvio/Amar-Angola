# Amar Angola — site institucional e administração

**Estado: homologação restrita em preview protegido. Não publicado oficialmente.**

Sistema de apoio à iniciativa social Amar Angola, com site institucional e painel administrativo para registro interno de doações, apadrinhamentos, despesas, cancelamentos, relatórios semestrais e galeria privada. Não processa pagamentos nem intermedeia adoções.

## Código ativo
- `index.html`, `style.css`, `institucional.js`: site institucional.
- `admin.html`, `painel.css`, `painel.js`: administração.
- `privacidade.html`: aviso provisório, sujeito à revisão.
- `api/`, `lib/`: backend Vercel e lógica de servidor.
- `sql/`: scripts versionados, não aplicar automaticamente ao banco existente.
- `scripts/`, `tests/`, `docs/`: operação, testes e evidências.

Os arquivos antigos `script.js`, `admin.js` e `public/` não fazem parte do build atual e não devem substituir os arquivos ativos.

## Desenvolvimento e verificação

```bash
npm ci
npm run check
npm run build
npm run dev
```

O último comando serve **apenas dist/** em http://127.0.0.1:8000 para visualização estática. Não executa as APIs, não reproduz autenticação nem deve servir a raiz do repositório. Para integração completa use preview protegido autorizado. A suíte integral é definida em `vercel.json`; não executar testes que alterem a base ativa.

## Segurança e operação
- Supabase Postgres e Storage privado; o bucket **galeria nunca deve ser público**.
- Backend com cookies HttpOnly, Secure em produção, SameSite Strict, revogação e limitação de tentativas.
- Redis Upstash para rate limiting. Segredos somente no servidor, nunca em arquivos públicos, argumentos de comandos ou Git.
- 12 funções Serverless no limite Hobby; não adicionar função independente sem avaliar o limite.
- Galeria pública, recebimento de doações pelo site, MFA incompleto e contador de visitas permanecem desabilitados.
- Não promover preview a produção, alterar plano ou domínio sem autorização.

## Documentação
- [Entrega consolidada](docs/ENTREGA-CONSOLIDADA-2026-12-16.md)
- [Manual administrativo](docs/MANUAL-ADMINISTRATIVO.md)
- [Operação do backend](README-BACKEND.md)
- [Backup e recuperação](docs/BACKUP-RECUPERACAO.md)
- [Homologação final](docs/HOMOLOGACAO-FINAL.md)
