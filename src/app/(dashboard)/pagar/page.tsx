"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  CalendarClock,
  CheckCircle2,
  AlertTriangle,
  BellRing,
  History,
  Repeat,
} from "lucide-react";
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
import { formatBRL, formatDateBR, formatDateTimeBR, toIsoDateInput } from "@/lib/format";
import { RECURRENCE_LABELS, TRANSACTION_STATUS_LABELS } from "@/lib/constants";

interface AccountItem {
  id: string;
  name: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface BillItem {
  id: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amountCents: string;
  status: "PENDING" | "PAID" | "OVERDUE";
  occurredAt: string;
  dueDate: string | null;
  paidAt: string | null;
  isRecurring: boolean;
  recurrenceFrequency: string | null;
  notes: string | null;
  account: AccountItem;
  category: CategoryItem | null;
}

interface AuditLogItem {
  id: string;
  action: string;
  metadata: string | null;
  createdAt: string;
}

export default function ContasPagarPage() {
  const { toast } = useToast();

  const [bills, setBills] = useState<BillItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [historyLogs, setHistoryLogs] = useState<AuditLogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "PAID">("OPEN");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  // Modal Nova Conta a Pagar
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(() => toIsoDateInput());
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceFreq, setRecurrenceFreq] = useState("MONTHLY");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Confirmar Pagamento
  const [payTarget, setPayTarget] = useState<BillItem | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payDate, setPayDate] = useState(() => toIsoDateInput());
  const [paying, setPaying] = useState(false);

  const fetchAll = useCallback(async () => {
    const [txRes, accRes, catRes, histRes] = await Promise.all([
      apiFetch<{ items: BillItem[] }>(
        "/api/v1/transactions?type=EXPENSE&pageSize=100&sortBy=dueDate&sortOrder=asc"
      ),
      apiFetch<{ accounts: AccountItem[] }>("/api/v1/accounts"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories?type=EXPENSE"),
      apiFetch<{ logs: AuditLogItem[] }>("/api/v1/transactions/history?limit=15"),
    ]);
    return {
      bills: txRes.items,
      accounts: accRes.accounts,
      categories: catRes.categories,
      logs: histRes.logs,
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setBills(res.bills);
        setAccounts(res.accounts);
        setCategories(res.categories);
        setHistoryLogs(res.logs);
        if (res.accounts[0]) {
          setAccountId((p) => p || res.accounts[0].id);
          setPayAccountId((p) => p || res.accounts[0].id);
        }
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar contas a pagar.");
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
      const res = await fetchAll();
      setBills(res.bills);
      setAccounts(res.accounts);
      setCategories(res.categories);
      setHistoryLogs(res.logs);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar contas a pagar.");
    } finally {
      setLoading(false);
    }
  }

  async function handleScanAlerts() {
    setScanning(true);
    try {
      const res = await apiFetch<{ createdCount: number }>("/api/v1/alerts/scan", {
        method: "POST",
      });
      toast({
        type: "info",
        title: "Varredura de vencimentos concluida",
        description: `${res.createdCount} novo(s) alerta(s) gerado(s).`,
      });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro na varredura",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setScanning(false);
    }
  }

  async function handleCreateBill(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/transactions", {
        method: "POST",
        body: JSON.stringify({
          accountId,
          categoryId: categoryId || null,
          description: desc,
          amountCents: amount,
          type: "EXPENSE",
          status: "PENDING",
          paymentMethod: "BOLETO",
          occurredAt: `${dueDate}T12:00:00.000Z`,
          dueDate: `${dueDate}T12:00:00.000Z`,
          isRecurring,
          recurrenceFrequency: isRecurring ? recurrenceFreq : null,
          installmentsCount: 1,
          notes: notes || null,
        }),
      });
      toast({ type: "success", title: "Conta a pagar cadastrada!" });
      setModalOpen(false);
      setDesc("");
      setAmount("");
      setNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao cadastrar",
        description: err instanceof Error ? err.message : "Verifique os campos.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkPaid(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    try {
      await apiFetch(`/api/v1/transactions/${payTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          accountId: payAccountId,
          status: "PAID",
          paidAt: `${payDate}T12:00:00.000Z`,
        }),
      });
      toast({
        type: "success",
        title: "Conta marcada como paga!",
        description: "Saldo da conta atualizado automaticamente.",
      });
      setPayTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao pagar conta",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setPaying(false);
    }
  }

  const openBills = bills.filter((b) => b.status === "PENDING" || b.status === "OVERDUE");
  const paidBills = bills.filter((b) => b.status === "PAID");
  const overdueBills = openBills.filter((b) => b.status === "OVERDUE");
  const visibleBills = statusFilter === "OPEN" ? openBills : paidBills;

  const totalOpenCents = openBills.reduce((s, b) => s + BigInt(b.amountCents), 0n);
  const totalOverdueCents = overdueBills.reduce((s, b) => s + BigInt(b.amountCents), 0n);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas a Pagar"
        description="Controle boletos, compromissos recorrentes, vencimentos e baixas de pagamento."
        actions={
          <>
            <Button variant="secondary" size="sm" loading={scanning} onClick={handleScanAlerts}>
              <BellRing className="h-4 w-4" />
              Verificar vencimentos
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Nova conta a pagar
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-zinc-500">Total em Aberto</p>
          <p className="tabular-money mt-1 text-2xl font-semibold text-amber-600">
            {formatBRL(totalOpenCents)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">{openBills.length} compromisso(s)</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500">Contas Vencidas</p>
          <p className="tabular-money mt-1 text-2xl font-semibold text-red-600">
            {formatBRL(totalOverdueCents)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">{overdueBills.length} atrasada(s)</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500">Contas Pagas</p>
          <p className="tabular-money mt-1 text-2xl font-semibold text-emerald-600">
            {paidBills.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">Quitadas no historico</p>
        </Card>
      </div>

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setStatusFilter("OPEN")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            statusFilter === "OPEN"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Em aberto ({openBills.length})
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter("PAID")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            statusFilter === "PAID"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Pagas ({paidBills.length})
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : visibleBills.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="Nenhum compromisso nesta visualizacao"
          description="Cadastre contas a pagar para receber alertas antes do vencimento."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Cadastrar conta a pagar
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleBills.map((bill) => (
            <Card key={bill.id} className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold">{bill.description}</h3>
                  <Badge
                    tone={
                      bill.status === "PAID"
                        ? "success"
                        : bill.status === "OVERDUE"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {bill.status === "OVERDUE" && <AlertTriangle className="mr-1 h-3 w-3" />}
                    {TRANSACTION_STATUS_LABELS[bill.status] ?? bill.status}
                  </Badge>
                  {bill.isRecurring && (
                    <Badge tone="info">
                      <Repeat className="mr-1 h-3 w-3" />
                      {RECURRENCE_LABELS[bill.recurrenceFrequency ?? "MONTHLY"] ?? "Recorrente"}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-zinc-500">
                  Vencimento: {formatDateBR(bill.dueDate ?? bill.occurredAt)} • Conta:{" "}
                  {bill.account.name} • Categoria: {bill.category?.name ?? "Sem categoria"}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-money text-base font-semibold text-red-600 dark:text-red-400">
                  {formatBRL(bill.amountCents)}
                </span>
                {bill.status !== "PAID" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setPayTarget(bill);
                      setPayAccountId(bill.accountId);
                      setPayDate(toIsoDateInput());
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Marcar paga
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Historico de Alteracoes */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-zinc-500" />
          <h2 className="text-sm font-semibold">Historico de Alteracoes</h2>
        </div>
        {historyLogs.length === 0 ? (
          <p className="text-xs text-zinc-500">Nenhuma alteracao registrada ainda.</p>
        ) : (
          <div className="divide-y divide-zinc-100 text-xs dark:divide-zinc-800">
            {historyLogs.slice(0, 8).map((log) => {
              let meta: { description?: string; nextStatus?: string } = {};
              try {
                meta = log.metadata ? JSON.parse(log.metadata) : {};
              } catch {
                meta = {};
              }
              return (
                <div key={log.id} className="flex items-center justify-between py-2">
                  <span>
                    <strong>{log.action}</strong>
                    {meta.description ? ` — ${meta.description}` : ""}
                  </span>
                  <span className="text-zinc-500">{formatDateTimeBR(log.createdAt)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Modal Nova Conta a Pagar */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Cadastrar conta a pagar"
      >
        <form onSubmit={handleCreateBill} className="space-y-4">
          <Field label="Nome / Descricao da conta">
            <input
              required
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Ex: Aluguel, Energia Eletrica..."
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor (R$)">
              <input
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Vencimento">
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Conta prevista">
              <select
                required
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className={inputClassName}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Categoria">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Sem categoria</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
              />
              Pagamento recorrente
            </label>
            {isRecurring && (
              <select
                value={recurrenceFreq}
                onChange={(e) => setRecurrenceFreq(e.target.value)}
                className={inputClassName}
              >
                {Object.entries(RECURRENCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>
          <Field label="Observacoes">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClassName} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar compromisso
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Pagamento */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Confirmar pagamento"
        description={`${payTarget?.description ?? ""} — ${formatBRL(payTarget?.amountCents)}`}
      >
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <Field label="Conta utilizada no pagamento">
            <select
              required
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              className={inputClassName}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={paying}>
              Confirmar pagamento
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
