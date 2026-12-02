# Vértice Finanças

Sistema completo de gestão financeira pessoal e controle patrimonial, construído com arquitetura full-stack moderna, precisão matemática em centavos (`BigInt`), isolamento total de dados por usuário, conformidade com a LGPD e integração nativa com a **Calculadora Tributária da Reforma Tributária do Consumo (Receita Federal — CBS/IBS/IS)**.

---

## Visão Geral

O **Vértice Finanças** foi projetado para substituir planilhas dispersas e apps limitados por uma plataforma unificada, auditável e pronta para uso real em produção. Todas as operações financeiras (receitas, despesas, parcelas, transferências entre contas, faturas de cartão, amortização de dívidas, metas, investimentos e apuração tributária) são persistidas em banco relacional via **Prisma ORM** com integridade transacional.

---

## Tecnologias Utilizadas

| Camada | Tecnologias |
|---|---|
| **Frontend & UI** | Next.js `16.4.6` (App Router, Cache Components, Proxy), React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3`, Lucide Icons, Recharts `3.11.3` |
| **Backend & Validação** | Next.js Route Handlers (`/api/v1/*`), Zod `4.6.7`, arquitetura orientada a domínio (`src/domain`) e serviços (`src/services`) |
| **Banco de Dados & ORM** | Prisma ORM `6.19.3`, SQLite (`prisma/schema.prisma` para desenvolvimento local) e PostgreSQL (`prisma/schema.postgresql.prisma` + `docker-compose.yml` para produção) |
| **Autenticação & Segurança** | Sessões via cookies `HttpOnly` + HMAC-SHA256 (`Web Crypto API`), hash de senhas com `crypto.scrypt` + `timingSafeEqual`, rate limiting por IP, proteção de rotas via `src/proxy.ts`, `AuditLog` e conformidade LGPD |
| **Relatórios & Planilhas** | `pdf-lib` (exportação PDF), `exceljs` (exportação e importação `.xlsx`), geração/parsing CSV com detecção de duplicatas |
| **Integração Tributária** | Integração REST com as APIs oficiais da Receita Federal (`calculadora-rtc-regime-regular` e `calculadora-rtc-simples-nacional`) + motor exato em centavos e basis points |
| **Testes & Qualidade** | Vitest `5.1.2` (testes unitários e de integração em banco real), ESLint `9` (`eslint-config-next`), TypeScript strict |

---

## Módulos e Funcionalidades

1. **Dashboard Principal (`/`)**
   - KPIs em tempo real: patrimônio líquido, saldo disponível total, receitas/despesas do período, saldo do período, contas a pagar, contas a receber, valores previstos, total investido, faturas em aberto e comparação percentual com o período anterior.
   - Filtros por período: hoje, semana, mês, trimestre, semestre, ano e intervalo personalizado.
   - Gráficos interativos: Receitas vs Despesas, Evolução do Saldo e Patrimônio, Gastos por Categoria, Distribuição das Contas e Despesas Mensais.

2. **Movimentações (`/movimentacoes`)**
   - Cadastro, edição, duplicação e exclusão (com estorno automático no saldo da conta).
   - Suporte a parcelamento (até 120x com divisão exata de centavos sem perda de resto), recorrência (semanal a anual), anexo seguro de comprovantes (JPG, PNG, WEBP, PDF até 5 MB), busca por descrição, filtros combinados, ordenação e paginação.
   - Importação em lote via **CSV** e **Excel (`.xlsx`)** com prévia, validação linha a linha e detecção automática de duplicatas.

3. **Contas Bancárias e Carteiras (`/contas`)**
   - Múltiplos tipos (corrente, poupança, digital, dinheiro em espécie, investimentos, outras).
   - Transferências entre contas próprias com atualização atômica de saldos — sem contabilizar como receita ou despesa no consolidado.
   - Extrato individual com filtro por data e arquivamento/restauração de contas.

4. **Cartões de Crédito (`/cartoes`)**
   - Gestão de limite total, limite comprometido e limite disponível em tempo real.
   - Compras à vista ou parceladas (até 48x) alocadas automaticamente nas faturas conforme dia de fechamento e vencimento.
   - Pagamento de fatura sem dupla contagem de despesas no consolidado e visualização de compras parceladas futuras.

5. **Orçamento (`/orcamento`)**
   - Limites mensais por categoria com navegação histórica por mês/ano e criação de categorias personalizadas.
   - Alertas automáticos ao atingir **50%**, **75%**, **90%** e **100%** do orçamento e gráfico comparativo Planejado vs Realizado.

6. **Contas a Pagar (`/pagar`) & Contas a Receber (`/receber`)**
   - Central de compromissos com identificação automática de atrasos, baixa rápida de pagamento/recebimento, varredura de alertas de vencimento e histórico de alterações (`AuditLog`).

7. **Investimentos e Patrimônio (`/investimentos`)**
   - Registro de Renda Fixa, CDB, Tesouro Direto, Fundos, Ações, FIIs, Criptomoedas e outros ativos.
   - Aportes/resgates, atualização manual de valor atual (sem cotações simuladas), distribuição por classe e cálculo de ganho/perda.

8. **Metas Financeiras (`/metas`)**
   - Objetivos com contribuições, pausa/retomada/conclusão, notificação ao atingir 100%, cálculo de ritmo médio mensal, previsão de conclusão e gráfico de evolução acumulada.

9. **Dívidas e Empréstimos (`/dividas`)**
   - Controle de saldo devedor, registro de amortizações (principal + juros) e simulador comparativo de quitação **Avalanche vs Bola de Neve** com aporte extra mensal.

10. **Relatórios (`/relatorios`)**
    - Central com 12 demonstrativos: Mensal, Anual, Receitas por Período, Despesas por Período, Gastos por Categoria, Gastos por Cartão, Evolução do Patrimônio, Histórico de Contas, Comparação entre Meses, Fluxo de Caixa, Dívidas e Investimentos.
    - Exportação real em **PDF**, **Excel (`.xlsx`)** e **CSV**.

11. **Inteligência Financeira (`/inteligencia`)**
    - Diagnóstico determinístico sobre dados reais: categoria de maior gasto, mês de maior despesa, taxa de poupança, categorias em alta frente ao mês anterior e simulações reais de economia.

12. **Calculadora Tributária RTC (`/tributos`)**
    - Integração com as APIs oficiais da Receita Federal (`ReceitaFederal/calculadora-rtc-regime-regular` e `calculadora-rtc-simples-nacional`) para cálculo de **CBS, IBS e Imposto Seletivo (LC 214/2025)**.
    - Consulta às tabelas oficiais de dados abertos, exibição da Memória de Cálculo oficial, suporte offline por alíquotas nominais informadas em centavos e lançamento direto do tributo apurado em **Contas a Pagar**.

13. **Notificações (`/notificacoes`)**
    - Central de alertas de vencimentos, contas atrasadas, faturas, limites de orçamento, metas atingidas e segurança.

14. **Configurações, Backup e LGPD (`/configuracoes`)**
    - Perfil, moeda (`BRL` padrão), formato de data (`DD/MM/YYYY`), fuso horário (`America/Fortaleza` padrão), tema claro/escuro/sistema, alteração de senha, gestão de categorias, exportação e restauração de backup completo JSON e exclusão definitiva da conta (LGPD).

---

## Regras Matemáticas e Segurança

- **Zero ponto flutuante em dinheiro:** todos os valores monetários são armazenados e manipulados como inteiros em centavos (`BigInt`).
- **Idempotência e Atomicidade:** operações financeiras críticas utilizam `prisma.$transaction` e suporte a `idempotencyKey`.
- **Isolamento por Usuário:** todas as consultas, alterações e downloads de anexos validam `userId` a partir da sessão assinada no servidor.
- **Proteção contra vazamento de segredos:** arquivos `.env`, banco SQLite local (`prisma/*.db`), uploads (`.data/`) e chaves são ignorados pelo `.gitignore`.

---

## Estrutura do Projeto

```text
src/
├── app/
│   ├── (auth)/          # Telas de login, cadastro e recuperação de senha
│   ├── (dashboard)/     # Todas as 15 telas autenticadas do sistema
│   └── api/v1/          # Endpoints REST protegidos por sessão e Zod
├── components/          # Layout (AppShell), tema, toasts e componentes UI
├── domain/finance/      # Regras puras em centavos (ledger, cartão, dívida, metas, tributos)
├── lib/                 # Prisma client, sessão HMAC, scrypt, rate-limit, schemas Zod
├── services/            # Serviços de domínio conectados ao banco via Prisma
└── proxy.ts             # Proteção de rotas autenticadas (Next.js 16)
prisma/
├── schema.prisma            # Schema SQLite (dev local)
├── schema.postgresql.prisma # Schema PostgreSQL (produção)
└── migrations/              # Migrations versionadas
tests/
├── unit/                # Testes unitários das regras matemáticas
└── integration/         # Testes de integração reais contra o banco
```

---

## Executando Localmente (SQLite)

1. **Instale as dependências:**
   ```bash
   npm install
   ```

2. **Crie o arquivo `.env` a partir do exemplo:**
   ```bash
   cp .env.example .env
   ```
   Configure no `.env`:
   ```env
   DATABASE_URL="file:./dev.db"
   AUTH_SECRET="gere-uma-chave-aleatoria-segura-com-32-caracteres-ou-mais"
   DEFAULT_TIMEZONE="America/Fortaleza"
   ```

3. **Gere o Prisma Client e aplique as migrations:**
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

4. **Inicie o app:**
   ```bash
   npm run dev
   ```
   Acesse [http://localhost:3000](http://localhost:3000) e crie sua conta em `/register`.

---

## Executando Testes, Lint e Build

```bash
npm test       # Testes unitários e de integração (Vitest)
npm run lint   # Verificação ESLint
npm run build  # Validação TypeScript + build de produção Next.js
```

---

## Integração Opcional com a API Oficial da Receita Federal (RTC)

Para habilitar o cálculo oficial e consulta de dados abertos via API Java da Receita Federal:

1. Clone e compile (requer **JDK 25**):
   ```bash
   git clone https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git
   cd calculadora-rtc-regime-regular
   mkdir calculadora\db
   .\mvnw.cmd flyway:migrate -Dflyway.configFiles=flyway\flyway-pro.conf --batch-mode --errors
   .\mvnw.cmd clean package -DskipTests
   java -Dspring.profiles.active=offline -jar target\api-regime-geral.jar
   ```
2. Configure no `.env` do Vértice Finanças:
   ```env
   RECEITA_RTC_REGULAR_URL="http://localhost:8080/api/calculadora"
   ```
3. No Windows, você também pode iniciar ambos os serviços com `.\iniciar-sistema.ps1`.

---

## Produção (PostgreSQL + Docker / Vercel)

1. Para subir um PostgreSQL local com Docker:
   ```bash
   docker compose up -d
   ```
2. Copie `prisma/schema.postgresql.prisma` para `prisma/schema.prisma`, configure `DATABASE_URL`, `DIRECT_URL` e `AUTH_SECRET` forte no servidor de produção e execute:
   ```bash
   npx prisma migrate deploy
   npm run build
   npm run start
   ```
3. **Variáveis opcionais de produção** (nunca exponha segredos no frontend):
   - `AI_PROVIDER_API_KEY`: chave de LLM no servidor para enriquecer recomendações em Inteligência Financeira.
   - `STORAGE_BUCKET`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`: object storage compatível com S3 para comprovantes em ambientes serverless.
