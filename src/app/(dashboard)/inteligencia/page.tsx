"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sparkles, TrendingUp, Flame, PiggyBank, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingGrid,
  PageHeader,
} from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api-client";
import { formatBpsPercent, formatBRL } from "@/lib/format";

interface IntelligenceResponse {
  referencePeriod: { year: number; month: number };
  metrics: {
    currentIncomeCents: string;
    currentExpenseCents: string;
    monthlySavingsCents: string;
    savingsRateBps: number;
    budgetCommitmentBps: number;
    netWorthCents: string;
  };
  topCategory: { categoryId: string; name: string; amountCents: string } | null;
  highestSpendMonth: { month: number; year: number; amountCents: string } | null;
  increasedCategories: Array<{
    categoryId: string;
    name: string;
    currentCents: string;
    previousCents: string;
    deltaCents: string;
  }>;
  savingsSimulations: Array<{
    categoryName: string;
    currentMonthlyCents: string;
    reductionPercent: number;
    estimatedMonthlySavingCents: string;
    estimatedYearlySavingCents: string;
  }>;
  insights: string[];
  aiIntegration: {
    configured: boolean;
    note: string;
  };
}

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function InteligenciaPage() {
  const [data, setData] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchAll = useCallback(async () => {
    return apiFetch<IntelligenceResponse>("/api/v1/intelligence");
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar analise.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function reload() {
    setLoading(true);
    try {
      setData(await fetchAll());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar analise.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inteligencia Financeira"
        description="Diagnostico baseado exclusivamente nos seus dados reais registrados no sistema."
        actions={
          <Button variant="secondary" size="sm" onClick={reload} loading={loading}>
            <RefreshCw className="h-4 w-4" />
            Recalcular analise
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading && !data ? (
        <LoadingGrid count={4} />
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs text-zinc-500">Economia no Mes</p>
              <p
                className={`tabular-money mt-1 text-xl font-semibold ${
                  BigInt(data.metrics.monthlySavingsCents) >= 0n
                    ? "text-emerald-600"
                    : "text-red-600"
                }`}
              >
                {formatBRL(data.metrics.monthlySavingsCents)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Taxa de poupanca: {formatBpsPercent(data.metrics.savingsRateBps)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Maior Categoria do Mes</p>
              <p className="mt-1 text-lg font-semibold">
                {data.topCategory ? data.topCategory.name : "Sem gastos"}
              </p>
              <p className="tabular-money mt-1 text-xs text-zinc-500">
                {data.topCategory ? formatBRL(data.topCategory.amountCents) : "—"}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Mes de Maior Gasto ({data.referencePeriod.year})</p>
              <p className="mt-1 text-lg font-semibold">
                {data.highestSpendMonth
                  ? MONTH_NAMES[data.highestSpendMonth.month - 1]
                  : "Sem historico"}
              </p>
              <p className="tabular-money mt-1 text-xs text-zinc-500">
                {data.highestSpendMonth ? formatBRL(data.highestSpendMonth.amountCents) : "—"}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Orcamento Comprometido</p>
              <p className="tabular-money mt-1 text-xl font-semibold">
                {formatBpsPercent(data.metrics.budgetCommitmentBps)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                Patrimonio: {formatBRL(data.metrics.netWorthCents)}
              </p>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold">Observacoes e Recomendacoes</h2>
              </div>
              {data.insights.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Registre receitas, despesas e orcamentos neste mes para gerar recomendacoes personalizadas.
                </p>
              ) : (
                <ul className="space-y-2.5 text-sm">
                  {data.insights.map((text, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl border border-zinc-200/70 bg-zinc-50/70 p-3 text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950/50"
                    >
                      {text}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-semibold">Despesas em Alta vs Mes Anterior</h2>
              </div>
              {data.increasedCategories.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Nenhuma categoria apresentou aumento relevante em relacao ao mes anterior.
                </p>
              ) : (
                <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
                  {data.increasedCategories.map((cat) => (
                    <div key={cat.categoryId} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-medium">{cat.name}</p>
                        <p className="text-zinc-500">
                          Anterior: {formatBRL(cat.previousCents)} &rarr; Atual:{" "}
                          {formatBRL(cat.currentCents)}
                        </p>
                      </div>
                      <Badge tone="danger">+{formatBRL(cat.deltaCents)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <div className="mb-3 flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold">
                Simulacao Real de Economia (Reducao de 15% nas Maiores Categorias)
              </h2>
            </div>
            {data.savingsSimulations.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Sem despesas no mes atual para simular economia.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                {data.savingsSimulations.map((sim) => (
                  <div
                    key={sim.categoryName}
                    className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
                  >
                    <p className="text-sm font-semibold">{sim.categoryName}</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Gasto atual: {formatBRL(sim.currentMonthlyCents)}
                    </p>
                    <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">
                      Economia mensal (-15%):{" "}
                      <strong className="tabular-money">
                        {formatBRL(sim.estimatedMonthlySavingCents)}
                      </strong>
                    </p>
                    <p className="text-xs text-zinc-500">
                      Em 12 meses:{" "}
                      <strong className="tabular-money">
                        {formatBRL(sim.estimatedYearlySavingCents)}
                      </strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
            <TrendingUp className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{data.aiIntegration.note}</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
