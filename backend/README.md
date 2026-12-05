# IF Explore · Backend

API do IF Explore. Mantém uma cópia local do acervo da biblioteca, sincronizada com
o catálogo PHL do campus, e a classifica na taxonomia do projeto (áreas, cursos e
gêneros literários).

## Tecnologias

- **Python 3.12+** e **Django 5.2 LTS** (ORM, migrações, admin e comandos)
- **Django Ninja**: rotas, validação e documentação OpenAPI
- **SQLite** em modo WAL, com **FTS5** para a busca
- **Gemini**: descoberta com IA e explicações dos livros (opcional)
- **`phl_client`**: cliente do catálogo PHL, só com a biblioteca padrão ([API](phl_client/api.html))

## Como executar

A partir de `backend/`:

```bash
python -m venv .venv
```

```bash
source .venv/bin/activate   # Windows: .venv\Scripts\activate
```

```bash
pip install -r requirements.txt
```

```bash
python manage.py migrate        # cria o banco com a taxonomia inicial
```

```bash
python manage.py sync_catalog   # baixa o acervo do PHL (~1,5 min)
```

```bash
python manage.py runserver
```

| Endereço | O quê |
|---|---|
| <http://localhost:8000/api/docs> | Documentação interativa da API |
| <http://localhost:8000/admin/> | Admin (crie o usuário com `python manage.py createsuperuser`) |

### Configuração

Os padrões servem para desenvolvimento, então o `.env` é opcional. Para mudar algo:

```bash
cp .env.example .env
```

Todas as variáveis e seus padrões estão no [`.env.example`](.env.example). As que
mais importam:

| Variável | Para quê |
|---|---|
| `GEMINI_API_KEY` | Liga a IA. Sem ela, a descoberta usa só as regras. |
| `DJANGO_DEBUG` / `DJANGO_SECRET_KEY` | Em produção: `false` e uma chave própria (obrigatória). |
| `DJANGO_ALLOWED_HOSTS` | Hosts aceitos em produção. |
| `CORS_ALLOWED_ORIGINS` | Só se o frontend estiver em outro domínio. |

Variáveis do ambiente do sistema têm prioridade sobre o `.env`.

### Sincronização agendada

O `sync_catalog` deve rodar a cada 6 h. No Linux, com cron:

```cron
0 */6 * * * cd /srv/if-explore/backend && .venv/bin/python manage.py sync_catalog
```

No Windows, use o Agendador de Tarefas. Cada execução fica registrada no admin
(Sincronizações).

### Testes

```bash
python manage.py test
```

Os testes não acessam a rede: usam páginas reais do PHL salvas em
`phl_client/tests/fixtures/`.

### Deploy congelado (teste SUS)

Para o teste de usabilidade, a API pode rodar com um snapshot congelado do
acervo e nenhuma sincronização durante a coleta. O Render Free não tem disco
persistente: o banco precisa ir **dentro da imagem**, baixado no build.

1. Com o `runserver` parado, gere o snapshot:

```bash
python scripts/prepare_snapshot.py
```

O comando faz `VACUUM INTO` (cópia consistente, sem depender do WAL), remove
usuários, sessões e o log do admin, congela a disponibilidade e grava
`catalog-frozen.db.gz` (cerca de 24 MB). As contagens exatas da consulta ao vivo
são zeradas: a API mostra só a situação vinda da sincronização.

2. Publique `catalog-frozen.db.gz` como asset de uma release pública do GitHub,
   com a tag do dia (ex.: `catalog-2026-12-05`).

3. No Render, crie um Web Service com runtime **Docker**, `Root Directory`
   `backend` e `Dockerfile Path` `Dockerfile.prod` (ou use o `render.yaml` da
   raiz como Blueprint). Variáveis:

| Variável | Valor |
|---|---|
| `CATALOG_URL` | URL do asset da release (também vira build arg) |
| `DJANGO_DEBUG` | `false` |
| `DJANGO_SECRET_KEY` | gerada pelo Render |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,.onrender.com` |
| `CORS_ALLOWED_ORIGINS` | origem exata do front, ex.: `https://if-explore.pages.dev` |
| `COPIES_LIVE_MAX_AGE_MINUTES` | `525600` |
| `DISCOVERY_RATE` / `EXPLANATION_RATE` / `CATALOG_LINK_RATE` | `120/m` |
| `GEMINI_API_KEY` | opcional; sem ela, a IA cai nas regras |

O deploy é uma fotografia: não rode `sync_catalog`, mantenha o auto-deploy
desligado e não conte com escritas no banco — restart, spin-down ou redeploy
restauram o snapshot da imagem. Aqueça o serviço antes de cada sessão (o Render
Free hiberna após 15 minutos) e use `https://<serviço>.onrender.com/api` em
`VITE_API_BASE_URL` no frontend.

Para conferir a imagem localmente:

```bash
docker build -f Dockerfile.prod -t if-explore-api .
```

```bash
docker run --rm -p 8000:10000 \
  -e DJANGO_DEBUG=false \
  -e DJANGO_SECRET_KEY=local \
  -e DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1 \
  -e COPIES_LIVE_MAX_AGE_MINUTES=525600 \
  if-explore-api
```

O build baixa o asset indicado em `CATALOG_URL`; sem a variável, usa a release
padrão do `Dockerfile.prod`. Para testar sem a release, sirva o `.gz` com
`python -m http.server` e passe
`--build-arg CATALOG_URL=http://host.docker.internal:8000/catalog-frozen.db.gz`.

## Estrutura

```text
backend/
├── config/              # settings (variáveis de ambiente) e URLs
├── catalog/             # app do acervo
│   ├── models.py        # livros, taxonomia, sincronizações
│   ├── api.py           # rotas da API
│   ├── schemas.py       # contrato JSON (camelCase)
│   ├── admin.py         # curadoria da taxonomia
│   ├── services/        # regras: sync, busca, recomendações, IA…
│   └── management/commands/
├── scripts/             # snapshot congelado do deploy
├── phl_client/          # cliente do catálogo PHL
├── Dockerfile           # imagem de desenvolvimento (compose.yaml)
└── Dockerfile.prod      # imagem do deploy congelado
```

Convenções e organização: [docs/project-guidelines.md](docs/project-guidelines.md).

## API

Respostas em camelCase, ausentes como `null`, listas paginadas como
`{items, total, page, pageSize}`. Parâmetros e schemas completos em `/api/docs`.

| Rota | O que devolve |
|---|---|
| `GET /api/areas` · `/courses` · `/genres` | Taxonomia |
| `GET /api/languages` | Idiomas do acervo, do mais comum ao menos (opções do filtro de idioma) |
| `GET /api/books` | Busca e filtros (`q`, `area`, `course`, `genre`, `type`, `available`, `language`, `yearFrom`, `yearTo`, `sort`…); equipamentos nunca entram |
| `GET /api/books/{id}` | Livro completo, com exemplares atualizados ao vivo |
| `GET /api/books/{id}/related` | Mesmo autor e livros por afinidade |
| `GET /api/books/{id}/catalog` | Redireciona para a ficha no catálogo oficial |
| `GET /api/books/{id}/explanation` | Explicação simplificada gerada por IA |
| `POST /api/recommendations` | Prateleiras da home (dos seus gêneros, escolhidos para você, parecidos com os escolhidos); `shuffleSeed` sorteia entre os melhores de cada uma |
| `GET /api/recommendations/candidates` | Títulos para o onboarding (`genre`, `area`, `course`, `limit`, `shuffleSeed`, `exclude`): gêneros e áreas alternados, começando por um gênero; com `genre`, só completa com títulos desses gêneros; `shuffleSeed` sorteia entre uma janela maior de cada grupo, e `exclude` evita os títulos já mostrados |
| `GET /api/recommendations/candidates/similar` | Até `limit` títulos parecidos com o livro `book`, sem ele nem os ids de `exclude`; com `genre`, só devolve títulos literários desses gêneros |
| `POST /api/recommendations/ai` | 3 títulos escolhidos pela IA para o perfil, um de cada prateleira da home, com um gancho narrativo de cada um |
| `GET /api/status` | Tamanho do acervo e últimas sincronizações |

Listas na query string usam a chave repetida (`?area=a&area=b`).

## Detalhes importantes

### O PHL é frágil

O catálogo é um CGI do campus que sobe um processo por requisição. Por isso:

| Leitura | O que traz | Custo no PHL |
|---|---|---|
| `sync_catalog` (a cada 6 h) | Metadados de todo o acervo e situação resumida dos exemplares | ~7 requisições |
| Página do livro | Exemplares livres e empréstimos, ao vivo, se a última leitura tiver mais de 15 min | 1 requisição |
| Link para o catálogo oficial | Abre uma sessão no PHL e redireciona para a ficha | 1 requisição |

Nada no código pode fazer uma requisição por título do acervo.

### Sincronização segura

- O snapshot é aplicado numa única transação: a API lê a versão anterior até o fim.
- Um snapshot muito menor que o acervo atual, ou uma falha no download, é recusado
  sem alterar nada.
- Títulos que saem do catálogo são desativados, não apagados.
- A sincronização nunca sobrescreve a contagem exata da consulta ao vivo.
- Duas execuções do mesmo tipo nunca rodam ao mesmo tempo.

### Disponibilidade

A leitura em lote só diz quais situações existem num título, não quantos exemplares
estão livres. Por isso a API devolve `copies.status` (`available`, `on_loan`,
`uncertain`…), e o número exato só aparece depois da consulta ao vivo. Quem pegou um
livro emprestado nunca é lido nem gravado.

### Taxonomia

O PHL não conhece as áreas, cursos e gêneros do IF Explore: eles são derivados na
sincronização (`catalog/services/classification.py`) e editados no admin. Mudanças
valem na próxima sincronização. Os códigos de curso foram inferidos e ficam **não
confirmados** até a biblioteca validá-los.

A área vem do código CNPq do registro, exceto nas faixas da CDD em que ele costuma
vir errado: computação (004–006) é sempre Tecnologia, e agricultura, criação animal,
veterinária e alimentos (630–639, 664) são sempre Ciências Agrárias. Os prefixos de
CDD dos gêneros são comparados sem o prefixo de coleção do catálogo (`CE`, `R`,
`LIJ`).

### IA

O Gemini nunca busca no catálogo: a API seleciona candidatos do acervo local e a IA
só os ordena e explica. Do visitante, recebe só o perfil anônimo (nomes das áreas,
cursos e gêneros escolhidos e os títulos marcados), sem nenhum id. Qualquer falha (sem chave, erro, cota) cai na seleção por
regras. As explicações ficam em cache no banco. As rotas de IA têm limite por IP
(429 acima dele) e os pedidos não são gravados nem logados.
