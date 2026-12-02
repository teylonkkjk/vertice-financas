"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, CalendarCheck2, CheckCircle2, BellRing } from "lucide-react";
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
import { formatBRL, formatDateBR, toIsoDateInput } from "@/lib/format";
import { TRANSACTION_STATUS_LABELS } from "@/lib/constants";

interface AccountItem {
  id: string;
  name: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface ReceivableItem {
  id: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amountCents: string;
  status: "PENDING" | "RECEIVED" | "OVERDUE";
  occurredAt: string;
  dueDate: string | null;
  paidAt: string | null;
  notes: string | null;
  account: AccountItem;
  category: CategoryItem | null;
}

export default function ContasReceberPage() {
  const { toast } = useToast();

  const [items, setItems] = useState<ReceivableItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [filter, setFilter] = useState<"OPEN" | "RECEIVED">("OPEN");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Novo Recebimento
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(() => toIsoDateInput());
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Confirmar Recebimento
  const [receiveTarget, setReceiveTarget] = useState<ReceivableItem | null>(null);
  const [receiveAccountId, setReceiveAccountId] = useState("");
  const [receiveDate, setReceiveDate] = useState(() => toIsoDateInput());
  const [receiving, setReceiving] = useState(false);

  const fetchAll = useCallback(async () => {
    const [txRes, accRes, catRes] = await Promise.all([
      apiFetch<{ items: ReceivableItem[] }>(
        "/api/v1/transactions?type=INCOME&pageSize=100&sortBy=dueDate&sortOrder=asc"
      ),
      apiFetch<{ accounts: AccountItem[] }>("/api/v1/accounts"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories?type=INCOME"),
    ]);
    return {
      items: txRes.items,
      accounts: accRes.accounts,
      categories: catRes.categories,
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setAccounts(res.accounts);
        setCategories(res.categories);
        if (res.accounts[0]) {
          setAccountId((p) => p || res.accounts[0].id);
          setReceiveAccountId((p) => p || res.accounts[0].id);
        }
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar contas a receber.");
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
      setItems(res.items);
      setAccounts(res.accounts);
      setCategories(res.categories);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar contas a receber.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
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
          type: "INCOME",
          status: "PENDING",
          paymentMethod: "TRANSFER",
          occurredAt: `${dueDate}T12:00:00.000Z`,
          dueDate: `${dueDate}T12:00:00.000Z`,
          isRecurring: false,
          installmentsCount: 1,
          notes: notes || null,
        }),
      });
      toast({ type: "success", title: "Recebimento previsto cadastrado!" });
      setModalOpen(false);
      setDesc("");
      setAmount("");
      setNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao cadastrar",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmReceive(e: React.FormEvent) {
    e.preventDefault();
    if (!receiveTarget) return;
    setReceiving(true);
    try {
      await apiFetch(`/api/v1/transactions/${receiveTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          accountId: receiveAccountId,
          status: "RECEIVED",
          paidAt: `${receiveDate}T12:00:00.000Z`,
        }),
      });
      toast({
        type: "success",
        title: "Recebimento confirmado!",
        description: "Valor creditado na conta selecionada.",
      });
      setReceiveTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao confirmar recebimento",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setReceiving(false);
    }
  }

  async function handleScan() {
    const res = await apiFetch<{ createdCount: number }>("/api/v1/alerts/scan", {
      method: "POST",
    });
    toast({
      type: "info",
      title: "Verificacao de recebimentos",
      description: `${res.createdCount} alerta(s) criado(s).`,
    });
  }

  const openItems = items.filter((i) => i.status === "PENDING" || i.status === "OVERDUE");
  const receivedItems = items.filter((i) => i.status === "RECEIVED");
  const visible = filter === "OPEN" ? openItems : receivedItems;

  const totalOpenCents = openItems.reduce((s, i) => s + BigInt(i.amountCents), 0n);
  const totalReceivedCents = receivedItems.reduce((s, i) => s + BigInt(i.amountCents), 0n);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas a Receber"
        description="Acompanhe valores previstos, clientes, salarios e confirme recebimentos na conta."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleScan}>
              <BellRing className="h-4 w-4" />
              Verificar alertas
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Novo recebimento
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <p className="text-xs text-zinc-500">Total Previsto a Receber</p>
          <p className="tabular-money mt-1 text-2xl font-semibold text-emerald-600">
            {formatBRL(totalOpenCents)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">{openItems.length} lancamento(s) pendente(s)</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500">Total Ja Recebido</p>
          <p className="tabular-money mt-1 text-2xl font-semibold">{formatBRL(totalReceivedCents)}</p>
          <p className="mt-1 text-[11px] text-zinc-400">{receivedItems.length} liquidado(s)</p>
        </Card>
      </div>

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setFilter("OPEN")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            filter === "OPEN"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Previstos ({openItems.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("RECEIVED")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            filter === "RECEIVED"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Recebidos ({receivedItems.length})
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 className="h-5 w-5" />}
          title="Nenhum recebimento nesta aba"
          description="Cadastre valores previstos para acompanhar entradas futuras."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Registrar recebimento previsto
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">{item.description}</h3>
                  <Badge
                    tone={
                      item.status === "RECEIVED"
                        ? "success"
                        : item.status === "OVERDUE"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {TRANSACTION_STATUS_LABELS[item.status] ?? item.status}
                  </Badge>
                </div>
                <p className="text-xs text-zinc-500">
                  Data prevista: {formatDateBR(item.dueDate ?? item.occurredAt)}
                  {item.paidAt ? ` • Recebido em: ${formatDateBR(item.paidAt)}` : ""} • Conta:{" "}
                  {item.account.name}
                </p>
                {item.notes && <p className="text-xs text-zinc-400">{item.notes}</p>}
              </div>
              <div className="flex items-center gap-3">
                <span className="tabular-money text-base font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatBRL(item.amountCents)}
                </span>
                {item.status !== "RECEIVED" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setReceiveTarget(item);
                      setReceiveAccountId(item.accountId);
                      setReceiveDate(toIsoDateInput());
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Marcar recebido
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Novo recebimento previsto"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Origem da receita">
            <input
              required
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Ex: Cliente X, Salario, Dividendo..."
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
            <Field label="Data prevista">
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
            <Field label="Conta de destino">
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
          <Field label="Observacoes">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClassName} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title="Confirmar recebimento"
        description={`${receiveTarget?.description ?? ""} — ${formatBRL(receiveTarget?.amountCents)}`}
      >
        <form onSubmit={handleConfirmReceive} className="space-y-4">
          <Field label="Conta creditada">
            <select
              required
              value={receiveAccountId}
              onChange={(e) => setReceiveAccountId(e.target.value)}
              className={inputClassName}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Data do recebimento">
            <input
              type="date"
              required
              value={receiveDate}
              onChange={(e) => setReceiveDate(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReceiveTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={receiving}>
              Confirmar recebimento
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
