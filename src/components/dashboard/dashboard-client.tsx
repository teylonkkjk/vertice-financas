"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Scale,
  Clock,
  Landmark,
  PiggyBank,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Card,
  Button,
  PageHeader,
  LoadingGrid,
  ErrorBanner,
  EmptyState,
  inputClassName,
} from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api-client";
import {
  calcDeltaPercent,
  centsToFloatForChart,
  formatBRL,
  toIsoDateInput,
} from "@/lib/format";

type PeriodKey = "today" | "week" | "month" | "quarter" | "semester" | "year" | "custom";

interface DashboardResponse {
  period: { type: PeriodKey; start: string; end: string };
  kpis: {
    totalAvailableBalanceCents: string;
    totalIncomeCents: string;
    totalExpenseCents: string;
    monthlyBalanceCents: string;
    accountsPayableCents: string;
    accountsReceivableCents: string;
    expectedExpenseCents: string;
    expectedIncomeCents: string;
    totalInvestedCents: string;
    totalDebtRemainingCents: string;
    unpaidCreditCardTotalCents: string;
    netWorthCents: string;
  };
  comparison: {
    previousIncomeCents: string;
    previousExpenseCents: string;
    previousBalanceCents: string;
  };
  charts: {
    expensesByCategory: Array<{
      categoryId: string;
      name: string;
      color: string;
      amountCents: string;
    }>;
    accountDistribution: Array<{
      id: string;
      name: string;
      type: string;
      color: string;
      balanceCents: string;
    }>;
    monthlySeries: Array<{
      month: number;
      label: string;
      incomeCents: string;
      expenseCents: string;
      netCents: string;
      cumulativeBalanceCents: string;
      estimatedNetWorthCents: string;
    }>;
  };
}

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: "today", label: "Hoje" },
  { key: "week", label: "Semana" },
  { key: "month", label: "Mes" },
  { key: "quarter", label: "Trimestre" },
  { key: "semester", label: "Semestre" },
  { key: "year", label: "Ano" },
  { key: "custom", label: "Personalizado" },
];

function KpiCard({
  title,
  value,
  subtext,
  icon,
  delta,
  invertDelta = false,
  highlight = false,
}: {
  title: string;
  value: string;
  subtext?: string;
  icon: React.ReactNode;
  delta?: number | null;
  invertDelta?: boolean;
  highlight?: boolean;
}) {
  const isPositive = delta !== undefined && delta !== null ? (invertDelta ? delta <= 0 : delta >= 0) : null;
  return (
    <Card
      className={
        highlight
          ? "border-zinc-900 bg-zinc-950 text-white dark:border-emerald-500/40 dark:bg-zinc-900"
          : ""
      }
    >
      <div className="flex items-center justify-between">
        <span
          className={`text-xs font-medium ${
            highlight ? "text-zinc-300" : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          {title}
        </span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
            highlight
              ? "bg-white/10 text-emerald-400"
              : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          }`}
        >
          {icon}
        </div>
      </div>
      <p
        className={`tabular-money mt-3 text-xl font-semibold tracking-tight sm:text-2xl ${
          highlight ? "text-white" : "text-zinc-950 dark:text-zinc-50"
        }`}
      >
        {value}
      </p>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
        {subtext && (
          <span className={highlight ? "text-zinc-400" : "text-zinc-500 dark:text-zinc-400"}>
            {subtext}
          </span>
        )}
        {delta !== undefined && delta !== null && (
          <span
            className={`inline-flex items-center gap-0.5 font-medium ${
              isPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {delta >= 0 ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(delta).toFixed(1).replace(".", ",")}%
          </span>
        )}
      </div>
    </Card>
  );
}

export function DashboardClient() {
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [customStart, setCustomStart] = useState(() => {
    const now = new Date();
    return toIsoDateInput(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEnd, setCustomEnd] = useState(() => toIsoDateInput(new Date()));
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    const qs = new URLSearchParams({ period });
    if (period === "custom") {
      qs.set("start", `${customStart}T00:00:00.000Z`);
      qs.set("end", `${customEnd}T23:59:59.999Z`);
    }
    return apiFetch<DashboardResponse>(`/api/v1/dashboard?${qs.toString()}`);
  }, [period, customStart, customEnd]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchDashboard();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar dashboard.");
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then((res) => {
        if (active) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Erro ao carregar dashboard.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  const incomeDelta = data
    ? calcDeltaPercent(data.kpis.totalIncomeCents, data.comparison.previousIncomeCents)
    : null;
  const expenseDelta = data
    ? calcDeltaPercent(data.kpis.totalExpenseCents, data.comparison.previousExpenseCents)
    : null;

  const barSeries =
    data?.charts.monthlySeries.map((m) => ({
      name: m.label,
      Receitas: centsToFloatForChart(m.incomeCents),
      Despesas: centsToFloatForChart(m.expenseCents),
      Saldo: centsToFloatForChart(m.cumulativeBalanceCents),
      Patrimonio: centsToFloatForChart(m.estimatedNetWorthCents),
    })) ?? [];

  const categoryPieData =
    data?.charts.expensesByCategory.map((c) => ({
      name: c.name,
      color: c.color,
      value: centsToFloatForChart(c.amountCents),
      amountCents: c.amountCents,
    })) ?? [];

  const totalCategoryExpense = categoryPieData.reduce((s, c) => s + c.value, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Financeiro"
        description="Acompanhe saldos, fluxo de caixa, investimentos e evolucao patrimonial em tempo real."
        actions={
          <Button variant="secondary" size="sm" onClick={loadData} loading={loading}>
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </Button>
        }
      />

      {/* Filtros de Periodo */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex flex-wrap rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPeriod(opt.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                period === opt.key
                  ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className={`${inputClassName} w-auto py-1.5 text-xs`}
            />
            <span className="text-xs text-zinc-500">ate</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className={`${inputClassName} w-auto py-1.5 text-xs`}
            />
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadData} />}

      {loading && !data ? (
        <LoadingGrid count={8} />
      ) : data ? (
        <>
          {/* KPIs Principais */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              highlight
              title="Patrimonio Liquido"
              value={formatBRL(data.kpis.netWorthCents)}
              subtext={`Investido: ${formatBRL(data.kpis.totalInvestedCents)}`}
              icon={<Scale className="h-4 w-4" />}
            />
            <KpiCard
              title="Saldo Total Disponivel"
              value={formatBRL(data.kpis.totalAvailableBalanceCents)}
              subtext={`${data.charts.accountDistribution.length} conta(s) ativa(s)`}
              icon={<Wallet className="h-4 w-4" />}
            />
            <KpiCard
              title="Receitas no Periodo"
              value={formatBRL(data.kpis.totalIncomeCents)}
              subtext={`Previsto: ${formatBRL(data.kpis.expectedIncomeCents)}`}
              delta={incomeDelta}
              icon={<TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Despesas no Periodo"
              value={formatBRL(data.kpis.totalExpenseCents)}
              subtext={`Previsto: ${formatBRL(data.kpis.expectedExpenseCents)}`}
              delta={expenseDelta}
              invertDelta
              icon={<TrendingDown className="h-4 w-4 text-red-600 dark:text-red-400" />}
            />
          </div>

          {/* KPIs Secundarios */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Saldo do Periodo"
              value={formatBRL(data.kpis.monthlyBalanceCents)}
              subtext={`Anterior: ${formatBRL(data.comparison.previousBalanceCents)}`}
              icon={<Landmark className="h-4 w-4" />}
            />
            <KpiCard
              title="Contas a Pagar"
              value={formatBRL(data.kpis.accountsPayableCents)}
              subtext={`Faturas abertas: ${formatBRL(data.kpis.unpaidCreditCardTotalCents)}`}
              icon={<Clock className="h-4 w-4 text-amber-600" />}
            />
            <KpiCard
              title="Contas a Receber"
              value={formatBRL(data.kpis.accountsReceivableCents)}
              subtext="Compromissos pendentes"
              icon={<Clock className="h-4 w-4 text-emerald-600" />}
            />
            <KpiCard
              title="Total Investido"
              value={formatBRL(data.kpis.totalInvestedCents)}
              subtext={`Dividas ativas: ${formatBRL(data.kpis.totalDebtRemainingCents)}`}
              icon={<PiggyBank className="h-4 w-4 text-sky-600" />}
            />
          </div>

          {/* Graficos Linha 1: Receitas vs Despesas + Evolucao do Saldo e Patrimonio */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Receitas vs Despesas (Anual)</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Comparativo mensal consolidado do banco de dados
                  </p>
                </div>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barSeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: unknown) =>
                        formatBRL(Math.round(Number(val ?? 0) * 100))
                      }
                    />
                    <Bar dataKey="Receitas" fill="#059669" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Despesas" fill="#DC2626" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <div className="mb-4">
                <h2 className="text-sm font-semibold">Evolucao do Saldo e Patrimonio</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Progressao acumulada ao longo do ano
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={barSeries}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: unknown) =>
                        formatBRL(Math.round(Number(val ?? 0) * 100))
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey="Patrimonio"
                      stroke="#059669"
                      fill="#059669"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="Saldo"
                      stroke="#2563EB"
                      fill="#2563EB"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Graficos Linha 2: Gastos por Categoria + Distribuicao das Contas */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-4">
                <h2 className="text-sm font-semibold">Gastos por Categoria</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Despesas diretas e compras no cartao no periodo selecionado
                </p>
              </div>
              {categoryPieData.length === 0 ? (
                <EmptyState
                  icon={<TrendingDown className="h-5 w-5" />}
                  title="Sem despesas no periodo"
                  description="Registre sua primeira movimentacao para visualizar a distribuicao por categoria."
                  action={
                    <Link href="/movimentacoes">
                      <Button size="sm">Ir para Movimentacoes</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-2">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryPieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={84}
                          paddingAngle={2}
                        >
                          {categoryPieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: unknown) =>
                            formatBRL(Math.round(Number(val ?? 0) * 100))
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2.5">
                    {categoryPieData.slice(0, 6).map((cat) => {
                      const pct =
                        totalCategoryExpense > 0
                          ? ((cat.value / totalCategoryExpense) * 100).toFixed(1)
                          : "0.0";
                      return (
                        <div
                          key={cat.name}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="truncate font-medium">{cat.name}</span>
                          </span>
                          <span className="tabular-money text-zinc-600 dark:text-zinc-300">
                            {formatBRL(cat.amountCents)} ({pct}%)
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Distribuicao das Contas</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Saldo atual por conta bancaria ou carteira
                  </p>
                </div>
                <Link
                  href="/contas"
                  className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Gerenciar
                </Link>
              </div>
              {data.charts.accountDistribution.length === 0 ? (
                <EmptyState
                  icon={<Landmark className="h-5 w-5" />}
                  title="Nenhuma conta cadastrada"
                  description="Cadastre suas contas bancarias e carteiras para acompanhar seu saldo consolidado."
                  action={
                    <Link href="/contas">
                      <Button size="sm">Cadastrar primeira conta</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {data.charts.accountDistribution.map((acc) => {
                    const totalAvail = centsToFloatForChart(
                      data.kpis.totalAvailableBalanceCents
                    );
                    const accVal = centsToFloatForChart(acc.balanceCents);
                    const widthPct =
                      totalAvail > 0 && accVal > 0
                        ? Math.min(100, Math.round((accVal / totalAvail) * 100))
                        : 0;
                    return (
                      <div key={acc.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-medium">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: acc.color }}
                            />
                            {acc.name}
                          </span>
                          <span className="tabular-money font-semibold">
                            {formatBRL(acc.balanceCents)}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: acc.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Grafico Linha 3: Despesas Mensais Detalhadas */}
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Despesas Mensais</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Evolucao mensal das despesas liquidadas e faturas ao longo do ano
                </p>
              </div>
              <Link
                href="/relatorios"
                className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Ver relatorios
              </Link>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barSeries}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      formatBRL(Math.round(Number(val ?? 0) * 100))
                    }
                  />
                  <Bar dataKey="Despesas" fill="#F97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}