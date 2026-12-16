# DuoEstudo — Nathaly & Camille

Plataforma privada de estudos para concursos públicos, feita para duas
pessoas estudarem juntas: **Meu Plano** da Nathaly (DPDF Desenvolvimento de
Sistemas + CONFEF Assistente Administrativo + TJDFT no radar, com contagem
regressiva, fases e rodízio semanal), edital verticalizado com revisões
espaçadas e prioridade inteligente (Peso × Acerto), cronômetro global
flutuante com sons ambiente, sala de estudo ao vivo, caderno de erros,
simulados & discursiva, importador de edital por PDF, importador do Gran
Cursos e progresso conjunto da dupla em tempo real.

Versão deste pacote: **2026.12.16.2** (a mesma que aparece no rodapé da
Home e no cabeçalho do celular — use para conferir se o app instalado já
atualizou).

- **Nathaly** — Violeta `#8B5CF6` · DPDF + CONFEF + TJDFT
- **Camille** — Azul Royal `#2563EB` · foco no TRT 8ª Região

O login é individual (e-mail/senha no Supabase Auth) e define o perfil e a
cor automaticamente — não existe seletor de perfil dentro da plataforma.
A aba **Meu Plano** é só da Nathaly.

## Atualizar o app no celular (ícone da tela inicial)

1. Redeploye este pacote (Vercel) — os dados continuam no mesmo Supabase,
   nada é apagado.
2. No celular, **feche o app de verdade** (tire da lista de apps abertos)
   e reabra pelo ícone. O service worker novo assume na hora e a página
   recarrega já na versão nova.
3. Confira o rodapé da Home: tem que mostrar a versão 2026.12.16.2.
4. Se ainda mostrar a versão antiga, apague o ícone da tela inicial, abra
   o endereço do deploy no navegador, entre com seu login e adicione à
   tela inicial de novo.

## Rodando localmente

Pré-requisitos: Node.js 20+ e npm (ou pnpm/bun).

```bash
npm install
cp .env.example .env.local   # preencha as credenciais do Supabase
npm run dev                  # http://localhost:5173
```

Outros comandos:

```bash
npm run typecheck   # tsc --noEmit (sem erros de tipagem)
npm run build       # typecheck + build de produção em dist/
npm run preview     # serve o build de produção localmente
```

## Variáveis de ambiente

| Variável                 | Descrição                                  |
| ------------------------ | ------------------------------------------ |
| `VITE_SUPABASE_URL`      | URL do projeto Supabase                    |
| `VITE_SUPABASE_ANON_KEY` | Chave anon (pública) do projeto Supabase   |

Veja `.env.example`. Se as variáveis não existirem, `src/lib/supabase.ts`
usa um fallback embutido com as credenciais públicas atuais do projeto —
mas o recomendado é sempre configurar as variáveis no ambiente.

## Deploy na Vercel

1. Suba esta pasta para um repositório (GitHub/GitLab/Bitbucket) ou use
   `npx vercel` na raiz do projeto.
2. Na Vercel, importe o projeto — o preset **Vite** é detectado
   automaticamente (`npm run build`, saída `dist/`).
3. Em **Settings → Environment Variables**, cadastre
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Faça o deploy. Como é uma SPA de página única (sem rotas de URL), não é
   necessário nenhum rewrite. O `vercel.json` já manda os headers
   anti-cache do `index.html`/`sw.js`/`manifest.json` para o PWA
   instalado nunca ficar preso numa versão antiga.

## Supabase

O app espera as seguintes tabelas no projeto (com RLS permitindo leitura
das duas contas e escrita na própria linha):

- `profiles` — `id`, `name`, `theme_color`, `target_exam`, `exam_date`
- `syllabus_topics` — `id`, `user_id`, `subject`, `topic`, `theory_done`,
  `rev_24h`, `rev_7d`, `rev_30d`, `questions_done`, `questions_correct`,
  `weight`, `created_at`
- `study_sessions` — `id`, `user_id`, `subject`, `topic`, `category`,
  `duration_minutes`, `questions_done`, `questions_correct`, `notes`,
  `created_at`
- `error_notebook` — `id`, `user_id`, `subject`, `statement`,
  `error_reason`, `correct_answer`, `mastered`, `created_at`
- `duo_settings` — `id`, `weekly_goal_hours`
- `mock_exams` — `id`, `user_id`, `name`, `bank`, `exam_date`,
  `objective_score`, `objective_max`, `essay_score`, `essay_max`,
  `duration_minutes`, `notes`, `created_at`

Realtime (postgres_changes) é usado em `study_sessions`,
`syllabus_topics`, `error_notebook`, `duo_settings`, `profiles` e
`mock_exams`, e o canal de Presence `duo-live-presence` mostra quem está
estudando agora. No primeiro login de cada usuária, o edital inicial dela
é semeado automaticamente (`src/utils/seedData.ts`); no login da Nathaly,
o plano DPDF + base comum CONFEF/TJDFT é garantido de forma idempotente
(`applyDpdfPlan` em `src/services/api.ts`), sem apagar progresso e sem
tocar no perfil da Camille.

Se o Supabase estiver inacessível (ex.: preview sem rede externa), o login
cai para um modo local temporário em `localStorage`, com aviso na tela.

## Estrutura do projeto

```
public/
  manifest.json            # PWA da DuoEstudo
  sw.js                    # service worker anti-versão-antiga
  logo-nc.png              # monograma NC
src/
  lib/
    supabase.ts            # cliente @supabase/supabase-js (env + fallback)
    profiles.ts            # identidade visual/foco de cada usuária
    appVersion.ts          # versão visível + atualização forçada
  types/
    index.ts               # tipos da plataforma
  contexts/
    AuthContext.tsx        # sessão Supabase, perfil logado e tema
    TimerContext.tsx       # cronômetro global persistente, áudio
                           # ambiente e presença ao vivo
  services/
    api.ts                 # camada de dados (Supabase + fallback local)
  utils/
    dpdfPlan.ts            # plano DPDF + CONFEF + TJDFT da Nathaly
    pdfParser.ts           # extração de PDF (pdfjs-dist) + parser de edital
    priorityCalculator.ts  # prioridade Peso × Acerto × Revisões vencidas
    seedData.ts            # editais iniciais
    stats.ts               # semana, sequência, edital, revisões
    format.ts              # formatação e datas pt-BR
    granParser.ts          # parser do desempenho do Gran Cursos
    ambientAudio.ts        # ruído marrom/chuva via Web Audio API
  components/
    layout/                # Sidebar, MobileNav, FloatingTimer,
                           # SplashScreen, DuoLogo, LivePresence
    auth/                  # LandingLogin (Home + modal de login)
    dashboard/             # MyDashboard, DpdfPlan (Meu Plano),
                           # ExamCountdownModal, DuoProgress
    syllabus/              # SyllabusView, PdfImportModal
    focus/                 # FocusTimerTab, ErrorNotebookTab,
                           # MockExamsTab, GranImportTab,
                           # AmbientSoundControl
  App.tsx                  # Splash → Login → views principais
  main.tsx                 # entrada + registro do service worker
  index.css                # Tailwind v4 + tema dark minimalista
package.json
vite.config.ts
vercel.json                # headers anti-cache do PWA
tailwind.config.js
tsconfig.json
index.html
.env.example
```

## Notas

- A extração de texto do PDF carrega o `pdfjs-dist` (versão fixada) via
  CDN em tempo de execução e processa página a página, suportando editais
  longos (70+ páginas) sem travar a interface. O arquivo nunca sai do
  aparelho.
- Os sons ambiente são gerados 100% via Web Audio API — nenhum arquivo de
  áudio externo.
- O cronômetro é global e persistente: trocar de aba não pausa a contagem
  e recarregar a página recupera o tempo decorrido.
