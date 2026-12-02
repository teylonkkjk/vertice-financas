"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, TrendingUp, RefreshCw, Trash2, ArrowUpRight, Info } from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  LoadingGrid,
  Modal,
  PageHeader,
  inputClassName,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import {
  centsToFloatForChart,
  centsToInputBRL,
  formatBpsPercent,
  formatBRL,
  formatDateBR,
  toIsoDateInput,
} from "@/lib/format";
import { COLOR_PALETTE, INVESTMENT_TYPE_LABELS } from "@/lib/constants";

interface ContributionItem {
  id: string;
  amountCents: string;
  quantity: string;
  occurredAt: string;
  notes: string | null;
}

interface InvestmentItem {
  id: string;
  name: string;
  type: string;
  institution: string;
  investedCents: string;
  currentValueCents: string;
  quantity: string;
  appliedAt: string;
  reportedYieldBps: number | null;
  notes: string | null;
  lastManualUpdateAt: string;
  gainLossCents: string;
  gainLossBps: number;
  contributions: ContributionItem[];
}

interface InvestmentsResponse {
  investments: InvestmentItem[];
  summary: {
    totalInvestedCents: string;
    totalCurrentCents: string;
    totalGainLossCents: string;
    totalGainLossBps: number;
    distributionByType: Array<{ type: string; amountCents: string; shareBps: number }>;
  };
}

export default function InvestimentosPage() {
  const { toast } = useToast();

  const [data, setData] = useState<InvestmentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Novo Ativo
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("CDB");
  const [institution, setInstitution] = useState("");
  const [invested, setInvested] = useState("");
  const [currentVal, setCurrentVal] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [appliedAt, setAppliedAt] = useState(() => toIsoDateInput());
  const [yieldPercent, setYieldPercent] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Atualizar Valor Manual
  const [updateTarget, setUpdateTarget] = useState<InvestmentItem | null>(null);
  const [newCurrentValue, setNewCurrentValue] = useState("");
  const [updating, setUpdating] = useState(false);

  // Modal Aporte / Resgate
  const [contribTarget, setContribTarget] = useState<InvestmentItem | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribQty, setContribQty] = useState("0");
  const [contribDate, setContribDate] = useState(() => toIsoDateInput());
  const [contribNotes, setContribNotes] = useState("");
  const [savingContrib, setSavingContrib] = useState(false);

  const fetchAll = useCallback(async () => {
    return apiFetch<InvestmentsResponse>("/api/v1/investments");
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
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar investimentos.");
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
      setError(err instanceof Error ? err.message : "Erro ao carregar investimentos.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const yieldBps = yieldPercent.trim()
        ? Math.round(Number(yieldPercent.replace(",", ".")) * 100)
        : null;
      await apiFetch("/api/v1/investments", {
        method: "POST",
        body: JSON.stringify({
          name,
          type,
          institution,
          investedCents: invested,
          currentValueCents: currentVal.trim() ? currentVal : undefined,
          quantity: Number(quantity.replace(",", ".")) || 1,
          appliedAt: `${appliedAt}T12:00:00.000Z`,
          reportedYieldBps: Number.isFinite(yieldBps) ? yieldBps : null,
          notes: notes || null,
        }),
      });
      toast({ type: "success", title: "Investimento registrado!" });
      setCreateOpen(false);
      setName("");
      setInstitution("");
      setInvested("");
      setCurrentVal("");
      setYieldPercent("");
      setNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao registrar ativo",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateValue(e: React.FormEvent) {
    e.preventDefault();
    if (!updateTarget) return;
    setUpdating(true);
    try {
      await apiFetch(`/api/v1/investments/${updateTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({ currentValueCents: newCurrentValue }),
      });
      toast({ type: "success", title: "Valor atual atualizado!" });
      setUpdateTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao atualizar valor",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setUpdating(false);
    }
  }

  async function handleContribution(e: React.FormEvent) {
    e.preventDefault();
    if (!contribTarget) return;
    setSavingContrib(true);
    try {
      await apiFetch(`/api/v1/investments/${contribTarget.id}/contributions`, {
        method: "POST",
        body: JSON.stringify({
          amountCents: contribAmount,
          quantity: Number(contribQty.replace(",", ".")) || 0,
          occurredAt: `${contribDate}T12:00:00.000Z`,
          notes: contribNotes || null,
        }),
      });
      toast({ type: "success", title: "Aporte registrado!" });
      setContribTarget(null);
      setContribAmount("");
      setContribNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao registrar aporte",
        description: err instanceof Error ? err.message : "Verifique o valor.",
      });
    } finally {
      setSavingContrib(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/v1/investments/${id}`, { method: "DELETE" });
      toast({ type: "success", title: "Ativo removido." });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao remover ativo",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  const pieData =
    data?.summary.distributionByType.map((d, i) => ({
      name: INVESTMENT_TYPE_LABELS[d.type] ?? d.type,
      value: centsToFloatForChart(d.amountCents),
      amountCents: d.amountCents,
      color: COLOR_PALETTE[i % COLOR_PALETTE.length],
    })) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investimentos e Patrimonio"
        description="Acompanhe renda fixa, CDB, Tesouro Direto, acoes, FIIs, criptoativos e historico de aportes."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Novo investimento
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Os valores atuais refletem exclusivamente os aportes e atualizacoes manuais informados por voce (sem cotacoes simuladas).
        </span>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading && !data ? (
        <LoadingGrid count={4} />
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs text-zinc-500">Patrimonio Investido Atual</p>
              <p className="tabular-money mt-1 text-2xl font-semibold">
                {formatBRL(data.summary.totalCurrentCents)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Total Aplicado</p>
              <p className="tabular-money mt-1 text-2xl font-semibold">
                {formatBRL(data.summary.totalInvestedCents)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Ganhos e Perdas</p>
              <p
                className={`tabular-money mt-1 text-2xl font-semibold ${
                  BigInt(data.summary.totalGainLossCents) >= 0n
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {formatBRL(data.summary.totalGainLossCents)} (
                {formatBpsPercent(data.summary.totalGainLossBps)})
              </p>
            </Card>
          </div>

          {data.investments.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="h-5 w-5" />}
              title="Nenhum investimento cadastrado"
              description="Cadastre seus ativos financeiros para acompanhar rentabilidade e distribuicao patrimonial."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Adicionar primeiro ativo
                </Button>
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-1">
                <h2 className="mb-4 text-sm font-semibold">Distribuicao por Classe</h2>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={48}
                        outerRadius={80}
                      >
                        {pieData.map((entry) => (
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
                <div className="mt-3 space-y-2 text-xs">
                  {pieData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="tabular-money font-semibold">
                        {formatBRL(item.amountCents)}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <div className="space-y-4 lg:col-span-2">
                {data.investments.map((inv) => {
                  const gainPositive = BigInt(inv.gainLossCents) >= 0n;
                  return (
                    <Card key={inv.id}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold">{inv.name}</h3>
                            <Badge tone="info">
                              {INVESTMENT_TYPE_LABELS[inv.type] ?? inv.type}
                            </Badge>
                          </div>
                          <p className="text-xs text-zinc-500">
                            {inv.institution} • Aplicado em {formatDateBR(inv.appliedAt)} • Qtd:{" "}
                            {inv.quantity}
                            {inv.reportedYieldBps !== null
                              ? ` • Rent. informada: ${formatBpsPercent(inv.reportedYieldBps)}`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="tabular-money text-lg font-semibold">
                            {formatBRL(inv.currentValueCents)}
                          </p>
                          <p
                            className={`tabular-money text-xs font-medium ${
                              gainPositive ? "text-emerald-600" : "text-red-600"
                            }`}
                          >
                            {gainPositive ? "+" : ""}
                            {formatBRL(inv.gainLossCents)} ({formatBpsPercent(inv.gainLossBps)})
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                        <span className="text-zinc-500">
                          Aplicado: {formatBRL(inv.investedCents)} • Atualizado em{" "}
                          {formatDateBR(inv.lastManualUpdateAt)}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setUpdateTarget(inv);
                              setNewCurrentValue(centsToInputBRL(inv.currentValueCents));
                            }}
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Atualizar valor
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setContribTarget(inv);
                              setContribAmount("");
                            }}
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                            Novo aporte
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDelete(inv.id)}
                            className="rounded-lg p-1.5 text-zinc-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {inv.contributions.length > 0 && (
                        <div className="mt-3 rounded-xl bg-zinc-50 p-2.5 text-[11px] dark:bg-zinc-950/50">
                          <p className="mb-1 font-semibold text-zinc-500">Historico de aportes</p>
                          <div className="space-y-1">
                            {inv.contributions.slice(0, 4).map((c) => (
                              <div key={c.id} className="flex justify-between">
                                <span>
                                  {formatDateBR(c.occurredAt)} {c.notes ? `— ${c.notes}` : ""}
                                </span>
                                <span className="tabular-money font-medium">
                                  {formatBRL(c.amountCents)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Modal Novo Ativo */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Novo investimento"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Nome do ativo">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Tesouro Selic 2029, CDB 110% CDI..."
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo">
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={inputClassName}
              >
                {Object.entries(INVESTMENT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Instituicao / Corretora">
              <input
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex: BTG, XP, NuInvest..."
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor aplicado (R$)">
              <input
                required
                value={invested}
                onChange={(e) => setInvested(e.target.value)}
                placeholder="1.000,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Valor atual (opcional)">
              <input
                value={currentVal}
                onChange={(e) => setCurrentVal(e.target.value)}
                placeholder="Igual ao aplicado"
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Quantidade">
              <input
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Data da aplicacao">
              <input
                type="date"
                required
                value={appliedAt}
                onChange={(e) => setAppliedAt(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Rentabilidade (% a.a.)">
              <input
                value={yieldPercent}
                onChange={(e) => setYieldPercent(e.target.value)}
                placeholder="11,25"
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Observacoes">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClassName} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Cadastrar ativo
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Atualizar Valor Manual */}
      <Modal
        open={Boolean(updateTarget)}
        onClose={() => setUpdateTarget(null)}
        title={`Atualizar saldo — ${updateTarget?.name ?? ""}`}
      >
        <form onSubmit={handleUpdateValue} className="space-y-4">
          <Field label="Novo valor atual de mercado (R$)">
            <input
              required
              value={newCurrentValue}
              onChange={(e) => setNewCurrentValue(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setUpdateTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={updating}>
              Salvar valor
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Novo Aporte */}
      <Modal
        open={Boolean(contribTarget)}
        onClose={() => setContribTarget(null)}
        title={`Registrar aporte ou resgate — ${contribTarget?.name ?? ""}`}
        description="Use valor positivo para aporte ou negativo para resgate (ex: -500,00)."
      >
        <form onSubmit={handleContribution} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor (R$)">
              <input
                required
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="500,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Quantidade adicional">
              <input
                value={contribQty}
                onChange={(e) => setContribQty(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Data">
            <input
              type="date"
              required
              value={contribDate}
              onChange={(e) => setContribDate(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <Field label="Observacoes">
            <input
              value={contribNotes}
              onChange={(e) => setContribNotes(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setContribTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingContrib}>
              Registrar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
