"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileBarChart2, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingGrid,
  PageHeader,
  inputClassName,
} from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api-client";

type ReportType =
  | "monthly"
  | "annual"
  | "income"
  | "expenses"
  | "categories"
  | "cards"
  | "networth"
  | "accounts"
  | "comparison"
  | "cashflow"
  | "debts"
  | "investments";

interface TabularReport {
  title: string;
  subtitle: string;
  columns: string[];
  rows: string[][];
  summary: Record<string, string>;
}

const REPORT_OPTIONS: Array<{ key: ReportType; label: string }> = [
  { key: "monthly", label: "Demonstrativo Mensal" },
  { key: "annual", label: "Demonstrativo Anual" },
  { key: "income", label: "Receitas por Periodo" },
  { key: "expenses", label: "Despesas por Periodo" },
  { key: "categories", label: "Gastos por Categoria" },
  { key: "cards", label: "Gastos por Cartao" },
  { key: "networth", label: "Evolucao do Patrimonio" },
  { key: "accounts", label: "Historico de Contas" },
  { key: "comparison", label: "Comparacao entre Meses" },
  { key: "cashflow", label: "Fluxo de Caixa" },
  { key: "debts", label: "Relatorio de Dividas" },
  { key: "investments", label: "Relatorio de Investimentos" },
];

const MONTHS = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function RelatoriosPage() {
  const now = new Date();
  const [type, setType] = useState<ReportType>("monthly");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [report, setReport] = useState<TabularReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const buildQuery = useCallback(
    (format = "json") => {
      const sp = new URLSearchParams({
        type,
        year: String(year),
        month: String(month),
        format,
      });
      if (startDate) sp.set("start", `${startDate}T00:00:00.000Z`);
      if (endDate) sp.set("end", `${endDate}T23:59:59.999Z`);
      return `/api/v1/reports?${sp.toString()}`;
    },
    [type, year, month, startDate, endDate]
  );

  useEffect(() => {
    let active = true;
    apiFetch<{ report: TabularReport }>(buildQuery("json"))
      .then((res) => {
        if (active) {
          setReport(res.report);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao gerar relatorio.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildQuery]);

  async function reload() {
    setLoading(true);
    try {
      const res = await apiFetch<{ report: TabularReport }>(buildQuery("json"));
      setReport(res.report);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar relatorio.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Relatorios"
        description="Consulte demonstrativos reais e exporte em PDF, Excel (.xlsx) ou CSV."
        actions={
          <>
            <a href={buildQuery("pdf")} download>
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" />
                PDF
              </Button>
            </a>
            <a href={buildQuery("xlsx")} download>
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" />
                Excel
              </Button>
            </a>
            <a href={buildQuery("csv")} download>
              <Button variant="secondary" size="sm">
                <Download className="h-4 w-4" />
                CSV
              </Button>
            </a>
          </>
        }
      />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as ReportType)}
            className={inputClassName}
          >
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className={inputClassName}
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={2020}
            max={2100}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className={inputClassName}
          />

          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={inputClassName}
            title="Inicio personalizado"
          />

          <div className="flex gap-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className={inputClassName}
              title="Fim personalizado"
            />
            <Button variant="secondary" onClick={reload} title="Atualizar">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading && !report ? (
        <LoadingGrid count={3} />
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {Object.entries(report.summary).map(([label, val]) => (
              <Card key={label}>
                <p className="text-xs text-zinc-500">{label}</p>
                <p className="tabular-money mt-1 text-xl font-semibold">{val}</p>
              </Card>
            ))}
          </div>

          <Card className="overflow-hidden p-0">
            <div className="border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <h2 className="text-base font-semibold">{report.title}</h2>
              <p className="text-xs text-zinc-500">{report.subtitle}</p>
            </div>

            {report.rows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<FileBarChart2 className="h-5 w-5" />}
                  title="Sem registros para este relatorio"
                  description="Tente selecionar outro periodo ou cadastre movimentacoes financeiras."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                    <tr>
                      {report.columns.map((col) => (
                        <th key={col} className="px-4 py-3">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {report.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-4 py-2.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
