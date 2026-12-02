"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Scale, Calculator, DollarSign, Trash2 } from "lucide-react";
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
import { formatBpsPercent, formatBRL, formatDateBR, toIsoDateInput } from "@/lib/format";
import { DEBT_STATUS_LABELS } from "@/lib/constants";

interface DebtPayment {
  id: string;
  installmentNumber: number | null;
  amountCents: string;
  principalCents: string;
  interestCents: string;
  paidAt: string;
  notes: string | null;
}

interface DebtItem {
  id: string;
  name: string;
  creditor: string;
  originalAmountCents: string;
  remainingBalanceCents: string;
  monthlyInterestRateBps: number;
  totalInstallments: number;
  installmentAmountCents: string;
  firstDueDate: string;
  status: string;
  notes: string | null;
  totalPaidCents: string;
  estimatedInterestCents: string;
  remainingInstallments: number;
  payments: DebtPayment[];
}

interface DebtsResponse {
  debts: DebtItem[];
  summary: {
    totalOriginalCents: string;
    totalPaidCents: string;
    totalRemainingCents: string;
    estimatedTotalInterestCents: string;
  };
}

interface SimulationSide {
  strategy: string;
  monthsToPayoff: number;
  totalInterestCents: string;
  totalPaidCents: string;
  unpayable: boolean;
}

interface SimulationResponse {
  extraMonthlyPaymentCents: string;
  avalanche: SimulationSide;
  snowball: SimulationSide;
  interestSavedWithAvalancheCents: string;
}

export default function DividasPage() {
  const { toast } = useToast();

  const [data, setData] = useState<DebtsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Nova Divida
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [creditor, setCreditor] = useState("");
  const [originalAmount, setOriginalAmount] = useState("");
  const [remainingBalance, setRemainingBalance] = useState("");
  const [ratePercent, setRatePercent] = useState("1,99");
  const [totalInstallments, setTotalInstallments] = useState(12);
  const [installmentAmount, setInstallmentAmount] = useState("");
  const [firstDueDate, setFirstDueDate] = useState(() => toIsoDateInput());
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Registrar Pagamento
  const [payTarget, setPayTarget] = useState<DebtItem | null>(null);
  const [payInstNum, setPayInstNum] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payPrincipal, setPayPrincipal] = useState("");
  const [payInterest, setPayInterest] = useState("0,00");
  const [payDate, setPayDate] = useState(() => toIsoDateInput());
  const [paying, setPaying] = useState(false);

  // Simulador Avalanche vs Bola de Neve
  const [extraMonthly, setExtraMonthly] = useState("300,00");
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [simulating, setSimulating] = useState(false);

  const fetchAll = useCallback(async () => {
    return apiFetch<DebtsResponse>("/api/v1/debts");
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
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar dividas.");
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
      setError(err instanceof Error ? err.message : "Erro ao carregar dividas.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const rateBps = Math.max(0, Math.round(Number(ratePercent.replace(",", ".")) * 100));
      await apiFetch("/api/v1/debts", {
        method: "POST",
        body: JSON.stringify({
          name,
          creditor,
          originalAmountCents: originalAmount,
          remainingBalanceCents: remainingBalance.trim() ? remainingBalance : undefined,
          monthlyInterestRateBps: Number.isFinite(rateBps) ? rateBps : 0,
          totalInstallments: Number(totalInstallments),
          installmentAmountCents: installmentAmount,
          firstDueDate: `${firstDueDate}T12:00:00.000Z`,
          notes: notes || null,
        }),
      });
      toast({ type: "success", title: "Divida registrada!" });
      setCreateOpen(false);
      setName("");
      setCreditor("");
      setOriginalAmount("");
      setRemainingBalance("");
      setInstallmentAmount("");
      setNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao registrar divida",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await apiFetch(`/api/v1/debts/${payTarget.id}/payments`, {
        method: "POST",
        body: JSON.stringify({
          installmentNumber: payInstNum ? Number(payInstNum) : null,
          amountCents: payAmount,
          principalCents: payPrincipal,
          interestCents: payInterest || "0",
          paidAt: `${payDate}T12:00:00.000Z`,
        }),
      });
      toast({ type: "success", title: "Amortizacao registrada!" });
      setPayTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao registrar pagamento",
        description: err instanceof Error ? err.message : "Verifique os valores.",
      });
    } finally {
      setPaying(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/v1/debts/${id}`, { method: "DELETE" });
      toast({ type: "success", title: "Divida removida." });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao remover",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setSimulating(true);
    try {
      const res = await apiFetch<SimulationResponse>("/api/v1/debts/simulate", {
        method: "POST",
        body: JSON.stringify({ extraMonthlyPaymentCents: extraMonthly || "0" }),
      });
      setSimResult(res);
    } catch (err) {
      toast({
        type: "error",
        title: "Erro na simulacao",
        description: err instanceof Error ? err.message : "Verifique o valor extra.",
      });
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestao de Dividas e Emprestimos"
        description="Controle saldo devedor, amortizacoes, juros e simule estrategias de quitacao."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nova divida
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
              <p className="text-xs text-zinc-500">Total Original</p>
              <p className="tabular-money mt-1 text-xl font-semibold">
                {formatBRL(data.summary.totalOriginalCents)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Total Ja Pago</p>
              <p className="tabular-money mt-1 text-xl font-semibold text-emerald-600">
                {formatBRL(data.summary.totalPaidCents)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Saldo Devedor Restante</p>
              <p className="tabular-money mt-1 text-xl font-semibold text-red-600">
                {formatBRL(data.summary.totalRemainingCents)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-zinc-500">Juros Estimados do Contrato</p>
              <p className="tabular-money mt-1 text-xl font-semibold text-amber-600">
                {formatBRL(data.summary.estimatedTotalInterestCents)}
              </p>
            </Card>
          </div>

          {/* Simulador Avalanche vs Snowball */}
          <Card>
            <div className="mb-4 flex items-center gap-2">
              <Calculator className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold">
                Simulador de Estrategias de Quitacao (Avalanche vs Bola de Neve)
              </h2>
            </div>
            <form onSubmit={handleSimulate} className="flex flex-wrap items-end gap-3">
              <div className="w-56">
                <Field label="Aporte extra mensal (R$)">
                  <input
                    value={extraMonthly}
                    onChange={(e) => setExtraMonthly(e.target.value)}
                    placeholder="300,00"
                    className={inputClassName}
                  />
                </Field>
              </div>
              <Button type="submit" loading={simulating} disabled={data.debts.length === 0}>
                Simular quitacao
              </Button>
            </form>

            {simResult && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Estrategia Avalanche (Maior Juros)</h3>
                    <Badge tone="success">Menor Juro</Badge>
                  </div>
                  {simResult.avalanche.unpayable ? (
                    <p className="mt-2 text-xs text-red-600">
                      As parcelas minimas nao cobrem os juros mensais. Aumente o aporte extra.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-1 text-xs">
                      <p>
                        Prazo ate quitar: <strong>{simResult.avalanche.monthsToPayoff} mes(es)</strong>
                      </p>
                      <p>
                        Juros totais: <strong>{formatBRL(simResult.avalanche.totalInterestCents)}</strong>
                      </p>
                      <p>
                        Total desembolsado: <strong>{formatBRL(simResult.avalanche.totalPaidCents)}</strong>
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Estrategia Bola de Neve (Menor Saldo)</h3>
                    <Badge tone="info">Vitorias Rapidas</Badge>
                  </div>
                  {simResult.snowball.unpayable ? (
                    <p className="mt-2 text-xs text-red-600">
                      As parcelas minimas nao cobrem os juros mensais.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-1 text-xs">
                      <p>
                        Prazo ate quitar: <strong>{simResult.snowball.monthsToPayoff} mes(es)</strong>
                      </p>
                      <p>
                        Juros totais: <strong>{formatBRL(simResult.snowball.totalInterestCents)}</strong>
                      </p>
                      <p>
                        Economia da Avalanche:{" "}
                        <strong className="text-emerald-600">
                          {formatBRL(simResult.interestSavedWithAvalancheCents)}
                        </strong>
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>

          {data.debts.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-5 w-5" />}
              title="Nenhuma divida registrada"
              description="Cadastre financiamentos, emprestimos ou parcelamentos para acompanhar a amortizacao."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Cadastrar divida
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {data.debts.map((debt) => (
                <Card key={debt.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold">{debt.name}</h3>
                        <Badge tone={debt.status === "PAID_OFF" ? "success" : "warning"}>
                          {DEBT_STATUS_LABELS[debt.status] ?? debt.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-zinc-500">
                        Credor: {debt.creditor} • Taxa: {formatBpsPercent(debt.monthlyInterestRateBps)} a.m. •{" "}
                        {debt.remainingInstallments} parcela(s) restante(s) de{" "}
                        {formatBRL(debt.installmentAmountCents)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-zinc-500">Saldo devedor</p>
                      <p className="tabular-money text-lg font-semibold text-red-600">
                        {formatBRL(debt.remainingBalanceCents)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                    <span className="text-zinc-500">
                      Original: {formatBRL(debt.originalAmountCents)} • Pago:{" "}
                      {formatBRL(debt.totalPaidCents)} • 1o venc: {formatDateBR(debt.firstDueDate)}
                    </span>
                    <div className="flex items-center gap-2">
                      {debt.status !== "PAID_OFF" && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setPayTarget(debt);
                            setPayInstNum(String(debt.payments.length + 1));
                            setPayAmount((Number(BigInt(debt.installmentAmountCents)) / 100).toFixed(2).replace(".", ","));
                            setPayPrincipal((Number(BigInt(debt.installmentAmountCents)) / 100).toFixed(2).replace(".", ","));
                            setPayInterest("0,00");
                          }}
                        >
                          <DollarSign className="h-3.5 w-3.5" />
                          Registrar pagamento
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(debt.id)}
                        className="rounded-lg p-1.5 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {debt.payments.length > 0 && (
                    <div className="mt-3 rounded-xl bg-zinc-50 p-2.5 text-[11px] dark:bg-zinc-950/50">
                      <p className="mb-1 font-semibold text-zinc-500">Historico de amortizacoes</p>
                      <div className="space-y-1">
                        {debt.payments.slice(0, 5).map((p) => (
                          <div key={p.id} className="flex justify-between">
                            <span>
                              {formatDateBR(p.paidAt)}{" "}
                              {p.installmentNumber ? `(Parcela ${p.installmentNumber})` : ""}
                            </span>
                            <span className="tabular-money">
                              Pago: {formatBRL(p.amountCents)} (Principal:{" "}
                              {formatBRL(p.principalCents)} | Juros: {formatBRL(p.interestCents)})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}

      {/* Modal Nova Divida */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Cadastrar divida">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome da divida">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Financiamento Auto"
                className={inputClassName}
              />
            </Field>
            <Field label="Credor">
              <input
                required
                value={creditor}
                onChange={(e) => setCreditor(e.target.value)}
                placeholder="Ex: Banco BV"
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor original (R$)">
              <input
                required
                value={originalAmount}
                onChange={(e) => setOriginalAmount(e.target.value)}
                placeholder="10.000,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Saldo devedor atual (opcional)">
              <input
                value={remainingBalance}
                onChange={(e) => setRemainingBalance(e.target.value)}
                placeholder="Igual ao original"
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Juros (% a.m.)">
              <input
                required
                value={ratePercent}
                onChange={(e) => setRatePercent(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Total de parcelas">
              <input
                type="number"
                min={1}
                max={600}
                required
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(Number(e.target.value))}
                className={inputClassName}
              />
            </Field>
            <Field label="Valor da parcela (R$)">
              <input
                required
                value={installmentAmount}
                onChange={(e) => setInstallmentAmount(e.target.value)}
                placeholder="950,00"
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Primeiro vencimento">
            <input
              type="date"
              required
              value={firstDueDate}
              onChange={(e) => setFirstDueDate(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <Field label="Observacoes">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClassName} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar divida
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Registrar Pagamento */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Registrar pagamento — ${payTarget?.name ?? ""}`}
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Numero da parcela">
              <input
                type="number"
                min={1}
                value={payInstNum}
                onChange={(e) => setPayInstNum(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Data do pagamento">
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Total pago (R$)">
              <input
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Abate principal (R$)">
              <input
                required
                value={payPrincipal}
                onChange={(e) => setPayPrincipal(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Juros pagos (R$)">
              <input
                value={payInterest}
                onChange={(e) => setPayInterest(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={paying}>
              Confirmar amortizacao
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
