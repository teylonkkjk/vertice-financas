"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  Copy,
  Pencil,
  Trash2,
  Paperclip,
  Upload,
  Repeat,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  FileSpreadsheet,
  ExternalLink,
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
import { centsToInputBRL, formatBRL, formatDateBR, toIsoDateInput } from "@/lib/format";
import {
  PAYMENT_METHOD_LABELS,
  RECURRENCE_LABELS,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/lib/constants";

interface AccountItem {
  id: string;
  name: string;
  color: string;
}

interface CategoryItem {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  color: string;
}

interface TransactionItem {
  id: string;
  accountId: string;
  categoryId: string | null;
  description: string;
  amountCents: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER_OUT" | "TRANSFER_IN" | "CARD_PAYMENT";
  status: "PENDING" | "PAID" | "RECEIVED" | "OVERDUE" | "CANCELLED";
  paymentMethod: string;
  occurredAt: string;
  dueDate: string | null;
  paidAt: string | null;
  notes: string | null;
  attachmentKey: string | null;
  isRecurring: boolean;
  recurrenceFrequency: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  account: AccountItem;
  category: CategoryItem | null;
}

interface PreviewRow {
  rowNumber: number;
  description: string;
  amountCents: string;
  type: "INCOME" | "EXPENSE";
  occurredAt: string;
  categoryName: string | null;
  status: "PAID" | "RECEIVED" | "PENDING";
  isDuplicate: boolean;
  error: string | null;
}

interface ImportPreviewResponse {
  fileName: string;
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  errorRows: number;
  rows: PreviewRow[];
}

function statusTone(status: string): "success" | "warning" | "danger" | "neutral" | "info" {
  switch (status) {
    case "PAID":
    case "RECEIVED":
      return "success";
    case "PENDING":
      return "warning";
    case "OVERDUE":
      return "danger";
    default:
      return "neutral";
  }
}

export default function MovimentacoesPage() {
  const { toast } = useToast();

  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterAccount, setFilterAccount] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [sortBy, setSortBy] = useState<"occurredAt" | "amountCents" | "dueDate">("occurredAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [formType, setFormType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [formDesc, setFormDesc] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formAccountId, setFormAccountId] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formOccurredAt, setFormOccurredAt] = useState(() => toIsoDateInput());
  const [formDueDate, setFormDueDate] = useState("");
  const [formPaymentMethod, setFormPaymentMethod] = useState("PIX");
  const [formStatus, setFormStatus] = useState<"PENDING" | "PAID" | "RECEIVED" | "OVERDUE">("PAID");
  const [formNotes, setFormNotes] = useState("");
  const [formRecurring, setFormRecurring] = useState(false);
  const [formRecurrenceFreq, setFormRecurrenceFreq] = useState("MONTHLY");
  const [formInstallments, setFormInstallments] = useState(1);
  const [formAttachmentKey, setFormAttachmentKey] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<TransactionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importAccountId, setImportAccountId] = useState("");
  const [importFileName, setImportFileName] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);

  const fetchTransactions = useCallback(async () => {
    const sp = new URLSearchParams();
    sp.set("page", String(page));
    sp.set("pageSize", "20");
    sp.set("sortBy", sortBy);
    sp.set("sortOrder", sortOrder);
    if (search.trim()) sp.set("search", search.trim());
    if (filterType) sp.set("type", filterType);
    if (filterStatus) sp.set("status", filterStatus);
    if (filterCategory) sp.set("categoryId", filterCategory);
    if (filterAccount) sp.set("accountId", filterAccount);
    if (filterFrom) sp.set("from", `${filterFrom}T00:00:00.000Z`);
    if (filterTo) sp.set("to", `${filterTo}T23:59:59.999Z`);

    return apiFetch<{
      items: TransactionItem[];
      pagination: { page: number; pageSize: number; total: number; totalPages: number };
    }>(`/api/v1/transactions?${sp.toString()}`);
  }, [page, sortBy, sortOrder, search, filterType, filterStatus, filterCategory, filterAccount, filterFrom, filterTo]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ accounts: AccountItem[] }>("/api/v1/accounts"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories"),
    ])
      .then(([accRes, catRes]) => {
        if (!active) return;
        setAccounts(accRes.accounts);
        setCategories(catRes.categories);
        if (accRes.accounts[0]) {
          setFormAccountId((prev) => prev || accRes.accounts[0].id);
          setImportAccountId((prev) => prev || accRes.accounts[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchTransactions()
      .then((res) => {
        if (!active) return;
        setTransactions(res.items);
        setPagination(res.pagination);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar movimentacoes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchTransactions]);

  async function reload() {
    setLoading(true);
    try {
      const res = await fetchTransactions();
      setTransactions(res.items);
      setPagination(res.pagination);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar movimentacoes.");
    } finally {
      setLoading(false);
    }
  }

  function openNewModal() {
    setEditingId(null);
    setFormType("EXPENSE");
    setFormDesc("");
    setFormAmount("");
    setFormAccountId(accounts[0]?.id ?? "");
    setFormCategoryId("");
    setFormOccurredAt(toIsoDateInput());
    setFormDueDate("");
    setFormPaymentMethod("PIX");
    setFormStatus("PAID");
    setFormNotes("");
    setFormRecurring(false);
    setFormRecurrenceFreq("MONTHLY");
    setFormInstallments(1);
    setFormAttachmentKey(null);
    setModalOpen(true);
  }

  function openEditModal(tx: TransactionItem) {
    setEditingId(tx.id);
    const t = tx.type === "INCOME" ? "INCOME" : "EXPENSE";
    setFormType(t);
    setFormDesc(tx.description);
    setFormAmount(centsToInputBRL(tx.amountCents));
    setFormAccountId(tx.accountId);
    setFormCategoryId(tx.categoryId ?? "");
    setFormOccurredAt(tx.occurredAt.slice(0, 10));
    setFormDueDate(tx.dueDate ? tx.dueDate.slice(0, 10) : "");
    setFormPaymentMethod(tx.paymentMethod);
    setFormStatus(
      tx.status === "CANCELLED" ? "PENDING" : tx.status
    );
    setFormNotes(tx.notes ?? "");
    setFormRecurring(tx.isRecurring);
    setFormRecurrenceFreq(tx.recurrenceFrequency ?? "MONTHLY");
    setFormInstallments(1);
    setFormAttachmentKey(tx.attachmentKey ?? null);
    setModalOpen(true);
  }

  function openDuplicateModal(tx: TransactionItem) {
    setEditingId(null);
    const t = tx.type === "INCOME" ? "INCOME" : "EXPENSE";
    setFormType(t);
    setFormDesc(`${tx.description} (Copia)`);
    setFormAmount(centsToInputBRL(tx.amountCents));
    setFormAccountId(tx.accountId);
    setFormCategoryId(tx.categoryId ?? "");
    setFormOccurredAt(toIsoDateInput());
    setFormDueDate(tx.dueDate ? tx.dueDate.slice(0, 10) : "");
    setFormPaymentMethod(tx.paymentMethod);
    setFormStatus(t === "INCOME" ? "RECEIVED" : "PAID");
    setFormNotes(tx.notes ?? "");
    setFormRecurring(tx.isRecurring);
    setFormRecurrenceFreq(tx.recurrenceFrequency ?? "MONTHLY");
    setFormInstallments(1);
    setFormAttachmentKey(null);
    setModalOpen(true);
  }

  async function handleAttachmentUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/attachments", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao enviar comprovante.");
      setFormAttachmentKey(data.attachmentKey);
      toast({ type: "success", title: "Comprovante anexado", description: file.name });
    } catch (err) {
      toast({
        type: "error",
        title: "Falha no upload",
        description: err instanceof Error ? err.message : "Erro ao enviar arquivo.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!formAccountId) {
      toast({ type: "error", title: "Selecione uma conta bancaria." });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        accountId: formAccountId,
        categoryId: formCategoryId || null,
        description: formDesc,
        amountCents: formAmount,
        type: formType,
        status: formStatus,
        paymentMethod: formPaymentMethod,
        occurredAt: `${formOccurredAt}T12:00:00.000Z`,
        dueDate: formDueDate ? `${formDueDate}T12:00:00.000Z` : null,
        notes: formNotes || null,
        attachmentKey: formAttachmentKey,
        ...(editingId
          ? {}
          : {
              isRecurring: formRecurring,
              recurrenceFrequency: formRecurring ? formRecurrenceFreq : null,
              installmentsCount: Number(formInstallments) || 1,
            }),
      };

      if (editingId) {
        await apiFetch(`/api/v1/transactions/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ type: "success", title: "Movimentacao atualizada!" });
      } else {
        await apiFetch("/api/v1/transactions", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast({
          type: "success",
          title: formInstallments > 1 ? `Lancamento em ${formInstallments}x criado!` : "Movimentacao registrada!",
        });
      }
      setModalOpen(false);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao salvar",
        description: err instanceof Error ? err.message : "Verifique os campos.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/v1/transactions/${deleteTarget.id}`, { method: "DELETE" });
      toast({ type: "success", title: "Movimentacao excluida e saldo recalculado." });
      setDeleteTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao excluir",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleSpreadsheetFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!importAccountId) {
      toast({ type: "error", title: "Selecione uma conta padrao antes de importar." });
      return;
    }
    setImportFileName(file.name);
    setImporting(true);
    try {
      const isXlsx = file.name.toLowerCase().endsWith(".xlsx");
      let body: Record<string, string>;
      if (isXlsx) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        body = {
          fileName: file.name,
          xlsxBase64: btoa(binary),
          defaultAccountId: importAccountId,
        };
      } else {
        const text = await file.text();
        body = {
          fileName: file.name,
          csvContent: text,
          defaultAccountId: importAccountId,
        };
      }
      const preview = await apiFetch<ImportPreviewResponse>("/api/v1/import/preview", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setImportPreview(preview);
    } catch (err) {
      toast({
        type: "error",
        title: "Erro na previa da planilha",
        description: err instanceof Error ? err.message : "Formato invalido.",
      });
      setImportPreview(null);
    } finally {
      setImporting(false);
    }
  }

  async function handleCommitImport() {
    if (!importPreview) return;
    const validRows = importPreview.rows.filter((r) => !r.error);
    if (validRows.length === 0) {
      toast({ type: "error", title: "Nenhuma linha valida para importar." });
      return;
    }
    setImporting(true);
    try {
      const res = await apiFetch<{ importedRows: number; skippedRows: number }>(
        "/api/v1/import/commit",
        {
          method: "POST",
          body: JSON.stringify({
            fileName: importPreview.fileName,
            defaultAccountId: importAccountId,
            skipDuplicates,
            rows: validRows.map((r) => ({
              description: r.description,
              amountCents: r.amountCents,
              type: r.type,
              occurredAt: r.occurredAt,
              categoryName: r.categoryName,
              status: r.status,
            })),
          }),
        }
      );
      toast({
        type: "success",
        title: "Importacao concluida",
        description: `${res.importedRows} importada(s), ${res.skippedRows} duplicada(s) ignorada(s).`,
      });
      setImportOpen(false);
      setImportPreview(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao importar",
        description: err instanceof Error ? err.message : "Falha ao gravar linhas.",
      });
    } finally {
      setImporting(false);
    }
  }

  const filteredCategoriesForForm = categories.filter((c) => c.type === formType);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Movimentacoes"
        description="Registre receitas, despesas a vista ou parceladas, recorrencias e comprovantes."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setImportPreview(null);
                setImportOpen(true);
              }}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Importar CSV / Planilha
            </Button>
            <Button size="sm" onClick={openNewModal}>
              <Plus className="h-4 w-4" />
              Nova movimentacao
            </Button>
          </>
        }
      />

      {/* Filtros */}
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar descricao..."
              className={`${inputClassName} pl-9`}
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">Todos os tipos</option>
            <option value="INCOME">Receitas</option>
            <option value="EXPENSE">Despesas</option>
            <option value="TRANSFER_OUT">Transferencia Saida</option>
            <option value="TRANSFER_IN">Transferencia Entrada</option>
            <option value="CARD_PAYMENT">Pagamento de Fatura</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">Todos os status</option>
            <option value="PAID">Pago</option>
            <option value="RECEIVED">Recebido</option>
            <option value="PENDING">Pendente</option>
            <option value="OVERDUE">Atrasado</option>
          </select>
          <select
            value={filterCategory}
            onChange={(e) => {
              setFilterCategory(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">Todas as categorias</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={filterAccount}
            onChange={(e) => {
              setFilterAccount(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">Todas as contas</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filterFrom}
            onChange={(e) => {
              setFilterFrom(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
            aria-label="Data inicial"
          />
          <input
            type="date"
            value={filterTo}
            onChange={(e) => {
              setFilterTo(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
            aria-label="Data final"
          />
          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "occurredAt" | "amountCents" | "dueDate")}
              className={inputClassName}
            >
              <option value="occurredAt">Ordenar: Data</option>
              <option value="amountCents">Ordenar: Valor</option>
              <option value="dueDate">Ordenar: Vencimento</option>
            </select>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSortOrder((s) => (s === "desc" ? "asc" : "desc"))}
              title="Inverter ordem"
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={4} />
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={<ArrowUpDown className="h-5 w-5" />}
          title="Nenhuma movimentacao encontrada"
          description="Cadastre uma receita ou despesa ou ajuste os filtros selecionados."
          action={
            <Button size="sm" onClick={openNewModal}>
              <Plus className="h-4 w-4" />
              Registrar movimentacao
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Descricao</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Conta</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-4 py-3 text-right">Acoes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {transactions.map((tx) => {
                  const isIncome = tx.type === "INCOME" || tx.type === "TRANSFER_IN";
                  const isImmutable = tx.type === "TRANSFER_IN" || tx.type === "TRANSFER_OUT" || tx.type === "CARD_PAYMENT";
                  return (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                        <div>{formatDateBR(tx.occurredAt)}</div>
                        {tx.dueDate && (
                          <div className="text-[11px] text-zinc-400">
                            Venc: {formatDateBR(tx.dueDate)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                          <span>{tx.description}</span>
                          {tx.isRecurring && (
                            <span title="Recorrente" className="text-sky-600 dark:text-sky-400">
                              <Repeat className="h-3.5 w-3.5" />
                            </span>
                          )}
                          {tx.attachmentKey && (
                            <a
                              href={`/api/v1/attachments/${tx.attachmentKey}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Ver comprovante"
                              className="text-emerald-600 hover:text-emerald-500 dark:text-emerald-400"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {TRANSACTION_TYPE_LABELS[tx.type] ?? tx.type} •{" "}
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {tx.category ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tx.category.color }}
                            />
                            {tx.category.name}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300">
                        {tx.account.name}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={statusTone(tx.status)}>
                          {TRANSACTION_STATUS_LABELS[tx.status] ?? tx.status}
                        </Badge>
                      </td>
                      <td
                        className={`tabular-money whitespace-nowrap px-4 py-3 text-right font-semibold ${
                          isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {formatBRL(tx.amountCents)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isImmutable && (
                            <>
                              <button
                                type="button"
                                onClick={() => openDuplicateModal(tx)}
                                title="Duplicar"
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(tx)}
                                title="Editar"
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx)}
                            title="Excluir"
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500 dark:border-zinc-800">
            <span>
              Mostrando pagina {pagination.page} de {pagination.totalPages} ({pagination.total} registros)
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Modal Criar/Editar Movimentacao */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Editar movimentacao" : "Nova movimentacao"}
        description="Valores sao convertidos com precisao exata em centavos."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
            {(["EXPENSE", "INCOME"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setFormType(t);
                  setFormStatus(t === "INCOME" ? "RECEIVED" : "PAID");
                  setFormCategoryId("");
                }}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  formType === t
                    ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-emerald-400"
                    : "text-zinc-500"
                }`}
              >
                {t === "EXPENSE" ? "Despesa" : "Receita"}
              </button>
            ))}
          </div>

          <Field label="Descricao">
            <input
              required
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="Ex: Supermercado, Salario..."
              className={inputClassName}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor (R$)">
              <input
                required
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                placeholder="0,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Conta">
              <select
                required
                value={formAccountId}
                onChange={(e) => setFormAccountId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Selecione...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Categoria">
              <select
                value={formCategoryId}
                onChange={(e) => setFormCategoryId(e.target.value)}
                className={inputClassName}
              >
                <option value="">Sem categoria</option>
                {filteredCategoriesForForm.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Forma de pagamento">
              <select
                value={formPaymentMethod}
                onChange={(e) => setFormPaymentMethod(e.target.value)}
                className={inputClassName}
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Data">
              <input
                type="date"
                required
                value={formOccurredAt}
                onChange={(e) => setFormOccurredAt(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Vencimento">
              <input
                type="date"
                value={formDueDate}
                onChange={(e) => setFormDueDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
            <Field label="Status">
              <select
                value={formStatus}
                onChange={(e) =>
                  setFormStatus(e.target.value as "PENDING" | "PAID" | "RECEIVED" | "OVERDUE")
                }
                className={inputClassName}
              >
                {formType === "EXPENSE" ? (
                  <>
                    <option value="PAID">Pago</option>
                    <option value="PENDING">Pendente</option>
                    <option value="OVERDUE">Atrasado</option>
                  </>
                ) : (
                  <>
                    <option value="RECEIVED">Recebido</option>
                    <option value="PENDING">Pendente</option>
                    <option value="OVERDUE">Atrasado</option>
                  </>
                )}
              </select>
            </Field>
          </div>

          {!editingId && (
            <div className="grid gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800 sm:grid-cols-2">
              <Field label="Parcelas">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={formInstallments}
                  onChange={(e) => setFormInstallments(Number(e.target.value))}
                  className={inputClassName}
                />
              </Field>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={formRecurring}
                    onChange={(e) => setFormRecurring(e.target.checked)}
                    className="rounded"
                  />
                  Movimentacao recorrente
                </label>
                {formRecurring && (
                  <select
                    value={formRecurrenceFreq}
                    onChange={(e) => setFormRecurrenceFreq(e.target.value)}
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
            </div>
          )}

          <Field label="Observacoes">
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Detalhes adicionais..."
              className={inputClassName}
            />
          </Field>

          <Field label="Comprovante (JPG, PNG, WEBP ou PDF ate 5MB)">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Enviando..." : "Anexar arquivo"}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
              {formAttachmentKey && (
                <a
                  href={`/api/v1/attachments/${formAttachmentKey}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Ver anexo <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {editingId ? "Salvar alteracoes" : "Registrar"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Exclusao */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Excluir movimentacao"
        description="O saldo da conta sera estornado automaticamente."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Tem certeza que deseja excluir <strong>{deleteTarget?.description}</strong> (
              {formatBRL(deleteTarget?.amountCents)})?
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>
              Confirmar exclusao
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Importacao CSV / Planilha */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importar movimentacoes (CSV ou Excel .xlsx)"
        description="Colunas aceitas: data, descricao, valor e opcionalmente tipo e categoria."
      >
        <div className="space-y-4">
          <Field label="Conta padrao de destino">
            <select
              value={importAccountId}
              onChange={(e) => setImportAccountId(e.target.value)}
              className={inputClassName}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Selecione o arquivo (.csv ou .xlsx)">
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={handleSpreadsheetFile}
              className={inputClassName}
            />
          </Field>

          {importPreview && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-zinc-100 p-2 dark:bg-zinc-800">
                  <div className="font-semibold">{importPreview.validRows}</div>
                  <div className="text-zinc-500">Validas</div>
                </div>
                <div className="rounded-xl bg-amber-50 p-2 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                  <div className="font-semibold">{importPreview.duplicateRows}</div>
                  <div>Duplicadas</div>
                </div>
                <div className="rounded-xl bg-red-50 p-2 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  <div className="font-semibold">{importPreview.errorRows}</div>
                  <div>Com erro</div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                Ignorar movimentacoes ja existentes (duplicadas)
              </label>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-900">
                    <tr>
                      <th className="p-2">Linha</th>
                      <th className="p-2">Descricao</th>
                      <th className="p-2">Valor</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {importPreview.rows.slice(0, 50).map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="p-2">{r.rowNumber}</td>
                        <td className="p-2">{r.description || "—"}</td>
                        <td className="tabular-money p-2">{formatBRL(r.amountCents)}</td>
                        <td className="p-2">
                          {r.error ? (
                            <Badge tone="danger">{r.error}</Badge>
                          ) : r.isDuplicate ? (
                            <Badge tone="warning">Duplicada</Badge>
                          ) : (
                            <Badge tone="success">Pronta</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-zinc-500">Arquivo: {importFileName}</p>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Fechar
            </Button>
            {importPreview && (
              <Button loading={importing} onClick={handleCommitImport}>
                Confirmar importacao
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
