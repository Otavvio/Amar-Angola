# Homologação final — Amar Angola
Executar em preview protegido, com dados sintéticos sem crianças. Registrar evidência, data, responsável e resultado de cada item. Não liberar produção com falha crítica.
- [ ] Login válido/inválido, limite de tentativas, cookie seguro, logout e revogação de sessão.
- [ ] APIs administrativas sem sessão retornam 401; mutações cross-origin bloqueadas.
- [ ] Doações, despesas e contribuições: cadastro, duplicidade, cancelamento, auditoria e totais.
- [ ] Encerramento de apadrinhamento com contribuição futura válida e cancelada.
- [ ] Relatórios: semestre aberto bloqueado, versões preservadas, repetição do mesmo UUID, impressão e filtros.
- [ ] Galeria: arquivo original de até 5 MB decimais na interface; verificar redução no navegador, validação do backend e WebP final de até 2 MiB, formatos, metadados, autorização, aprovação, ocultação, exclusão e auditoria de cada operação.
- [ ] Storage: verificar privacidade, MIME permitidos, limite nominal do bucket de pelo menos 2 MiB, limite global e upload autenticado. Meta nominal de 5 MiB confirmada na auditoria; não confundir com o limite do navegador. Upload autenticado permanece na homologação.
- [ ] Conferir objetos privados sem registro e registros sem objeto; tratar resíduos com autorização, sem excluir arquivos automaticamente.
- [ ] Galeria pública bloqueada, Pix indisponível, visitas desativadas enquanto privacidade pendente.
- [ ] Layout 320/375/768/1024/1440/1920 px, orientação, teclado, zoom 200%, Chrome/Edge/Firefox/Safari.
- [x] Backup real criptografado do banco e Storage, manifestos, restauração local e conciliação verificadas por evidências de execução do responsável (30–31/12/2026).
- [ ] Encerrar laboratório e proteger/reter evidências privadas, definir rotina e segunda cópia criptografada independente; restauração integral em serviço Storage isolado não executada.
- [ ] Conferir informações jurídicas, autorizações escritas, titularidade Pix, domínio e aprovação do responsável.
- [ ] Conferir build READY, logs, variáveis de produção e plano de reversão.
## Liberação
Somente mediante aprovação explícita. Se documentação incompleta, avaliar lançamento institucional sem Pix, galeria pública ou contador de visitas, após homologação e autorização. Não publicar automaticamente.


## Registro de homologação — 02/01/2027

Versão de referência técnica: `49d3983`, branch `seguranca-lancamento`. O registro não equivale a autorização de publicação. Os resultados manuais foram declarados pelo responsável; os resultados de auditoria e de recuperação possuem evidências distintas e não substituem a execução de cada cenário do checklist acima.

| Área | Testes manuais informados como aprovados | Evidência independente disponível |
| --- | ---: | --- |
| Autenticação | 6/6 | Histórico de login, logout e revogação preventiva |
| Dashboard | 8/8 | Homologação manual declarada |
| Gestão financeira | 9/9 | Histórico de criação e cancelamento; conciliação sem pendências e nenhuma movimentação ativa na conferência |
| Apadrinhamentos | 9/9 | Histórico de criação e encerramento; não foi possível vincular novos eventos ao último ciclo declarado |
| Relatórios | 8/8 | Histórico de consolidação; não foi possível vincular novas consolidações ao último ciclo declarado |
| Galeria privada | 10/10 | Histórico de upload privado, atualização e exclusão; conciliação banco/Storage sem divergências; não foi possível vincular novos eventos ao último ciclo declarado |
| Institucional e responsividade | 10/10 | Homologação manual declarada |
| **Total** | **60/60** | Aprovação informada, não 60 verificações independentes |

O responsável confirmou que as movimentações eram fictícias e haviam sido canceladas. Preservar o histórico; não remover registros ou encerrar outros vínculos por inferência. Nenhum dado pessoal, valor financeiro, fotografia, identificador de registro ou credencial integra este registro.

### Evidências técnicas e condições de continuidade

- Auditoria técnica anterior: 45 verificações aprovadas; conciliação sem divergências nas oito verificações. Bucket privado, limite nominal 5 MiB.
- Preview de referência: build READY, 243 testes automatizados aprovados, 12 funções dentro do limite do plano gratuito. A proteção de preview permanece requisito; não promover à produção.
- Recuperação local: manifesto de 11 tabelas coincidente; RLS habilitado nas 11; 9/9 funções verificadas; nenhum acesso direto indevido pelos papéis testados; sessões e desafios revogados localmente. Galeria recuperada em diretório privado e conciliada. O responsável informou e demonstrou encerramento do servidor local.
- Permanecem pendentes a segunda cópia independente criptografada, periodicidade e evidência de recuperação integral de Storage em serviço isolado.
- Para concluir a rastreabilidade do último ciclo, registrar versão e evidências dos cenários de apadrinhamento, consolidação de relatórios e galeria, sem recriar dados reais. A falta de correlação temporal não invalida o histórico, mas impede afirmar confirmação independente do ciclo mais recente.
- Manter os itens individuais do checklist abertos onde não há evidência específica (inclusive limites de tentativas, cookies, testes de navegadores e acessibilidade, configurações de produção e plano de reversão).
- Não habilitar MFA incompleto, doações públicas, galeria pública nem contador enquanto os respectivos requisitos não estiverem satisfeitos. Não alterar o plano gratuito ou publicar oficialmente.
- Pendências institucionais: identificação e autorização da entidade responsável, dados de contato, domínio, titularidade Pix e documentação de privacidade/consentimento. A liberação exige decisão explícita do responsável, com os riscos residuais documentados.


## Continuidade operacional — 02/01/2027
- Referência posterior: `4304bea` READY, 249/249 testes automatizados, 0 falhas; ferramenta de cópia independente validada com dados sintéticos. Cópia física ainda pendente.
- [Plano de reversão operacional](PLANO-REVERSAO-OPERACIONAL.md) documentado e revisão de metadados da implantação realizada. Ensaio de reversão efetivo, proteção de branch e segregação/configuração de ambientes permanecem como verificações pré-publicação. Não marcar o item de reversão como concluído apenas com o plano.
