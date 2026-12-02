"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  ArrowLeftRight,
  Landmark,
  Archive,
  ArchiveRestore,
  Pencil,
  FileText,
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
import { formatBRL, formatDateBR, toIsoDateInput } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS, COLOR_PALETTE } from "@/lib/constants";

interface AccountItem {
  id: string;
  name: string;
  institution: string | null;
  type: string;
  initialBalanceCents: string;
  currentBalanceCents: string;
  color: string;
  icon: string;
  isArchived: boolean;
}

interface StatementTx {
  id: string;
  description: string;
  amountCents: string;
  type: string;
  status: string;
  occurredAt: string;
}

export default function ContasPage() {
  const { toast } = useToast();

  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [transfers, setTransfers] = useState<StatementTx[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create / Edit Account Modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [accName, setAccName] = useState("");
  const [accInstitution, setAccInstitution] = useState("");
  const [accType, setAccType] = useState("CHECKING");
  const [accBalance, setAccBalance] = useState("0,00");
  const [accColor, setAccColor] = useState("#059669");
  const [savingAcc, setSavingAcc] = useState(false);

  // Transfer Modal
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferDate, setTransferDate] = useState(() => toIsoDateInput());
  const [transferDesc, setTransferDesc] = useState("");
  const [savingTransfer, setSavingTransfer] = useState(false);

  // Individual Statement Modal
  const [statementAcc, setStatementAcc] = useState<AccountItem | null>(null);
  const [statementTxs, setStatementTxs] = useState<StatementTx[]>([]);
  const [statementFrom, setStatementFrom] = useState("");
  const [statementTo, setStatementTo] = useState("");
  const [loadingStatement, setLoadingStatement] = useState(false);

  const fetchAll = useCallback(async () => {
    const [accRes, trRes] = await Promise.all([
      apiFetch<{ accounts: AccountItem[] }>(
        `/api/v1/accounts?includeArchived=${showArchived ? "true" : "false"}`
      ),
      apiFetch<{ items: StatementTx[] }>(
        "/api/v1/transactions?type=TRANSFER_OUT&pageSize=15"
      ),
    ]);
    return { accounts: accRes.accounts, transfers: trRes.items };
  }, [showArchived]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        setTransfers(res.transfers);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar contas.");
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
      setAccounts(res.accounts);
      setTransfers(res.transfers);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar contas.");
    } finally {
      setLoading(false);
    }
  }

  function openNewAccount() {
    setEditingAccount(null);
    setAccName("");
    setAccInstitution("");
    setAccType("CHECKING");
    setAccBalance("0,00");
    setAccColor("#059669");
    setAccountModalOpen(true);
  }

  function openEditAccount(acc: AccountItem) {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccInstitution(acc.institution ?? "");
    setAccType(acc.type);
    setAccColor(acc.color);
    setAccountModalOpen(true);
  }

  async function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setSavingAcc(true);
    try {
      if (editingAccount) {
        await apiFetch(`/api/v1/accounts/${editingAccount.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: accName,
            institution: accInstitution || null,
            color: accColor,
          }),
        });
        toast({ type: "success", title: "Conta atualizada!" });
      } else {
        await apiFetch("/api/v1/accounts", {
          method: "POST",
          body: JSON.stringify({
            name: accName,
            institution: accInstitution || null,
            type: accType,
            initialBalanceCents: accBalance || "0",
            color: accColor,
            icon: "wallet",
          }),
        });
        toast({ type: "success", title: "Conta cadastrada com sucesso!" });
      }
      setAccountModalOpen(false);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao salvar conta",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSavingAcc(false);
    }
  }

  async function toggleArchive(acc: AccountItem) {
    try {
      await apiFetch(`/api/v1/accounts/${acc.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isArchived: !acc.isArchived }),
      });
      toast({
        type: "success",
        title: acc.isArchived ? "Conta restaurada!" : "Conta arquivada!",
      });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao atualizar conta",
        description: err instanceof Error ? err.message : "Falha na operacao.",
      });
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setSavingTransfer(true);
    try {
      await apiFetch("/api/v1/transfers", {
        method: "POST",
        body: JSON.stringify({
          fromAccountId: fromId,
          toAccountId: toId,
          amountCents: transferAmount,
          occurredAt: `${transferDate}T12:00:00.000Z`,
          description: transferDesc || undefined,
        }),
      });
      toast({
        type: "success",
        title: "Transferencia realizada!",
        description: "Os saldos foram atualizados sem impactar receitas ou despesas.",
      });
      setTransferModalOpen(false);
      setTransferAmount("");
      setTransferDesc("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro na transferencia",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSavingTransfer(false);
    }
  }

  async function loadAccountStatement(acc: AccountItem, from = statementFrom, to = statementTo) {
    setStatementAcc(acc);
    setLoadingStatement(true);
    try {
      const sp = new URLSearchParams({ accountId: acc.id, pageSize: "50" });
      if (from) sp.set("from", `${from}T00:00:00.000Z`);
      if (to) sp.set("to", `${to}T23:59:59.999Z`);
      const res = await apiFetch<{ items: StatementTx[] }>(`/api/v1/transactions?${sp.toString()}`);
      setStatementTxs(res.items);
    } catch {
      setStatementTxs([]);
    } finally {
      setLoadingStatement(false);
    }
  }

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const totalBalanceCents = activeAccounts.reduce(
    (s, a) => s + BigInt(a.currentBalanceCents),
    0n
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas Bancarias e Carteiras"
        description="Gerencie contas correntes, digitais, poupancas, carteiras e transferencias internas."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={activeAccounts.length < 2}
              onClick={() => {
                setFromId(activeAccounts[0]?.id ?? "");
                setToId(activeAccounts[1]?.id ?? "");
                setTransferModalOpen(true);
              }}
            >
              <ArrowLeftRight className="h-4 w-4" />
              Transferir entre contas
            </Button>
            <Button size="sm" onClick={openNewAccount}>
              <Plus className="h-4 w-4" />
              Nova conta
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Card className="flex items-center gap-4 py-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Saldo Consolidado (Ativas)</p>
            <p className="tabular-money text-xl font-semibold">{formatBRL(totalBalanceCents)}</p>
          </div>
        </Card>

        <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Mostrar contas arquivadas
        </label>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={4} />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-5 w-5" />}
          title="Nenhuma conta cadastrada"
          description="Cadastre suas contas bancarias ou carteiras para iniciar o controle financeiro."
          action={
            <Button size="sm" onClick={openNewAccount}>
              <Plus className="h-4 w-4" />
              Cadastrar primeira conta
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id} className={acc.isArchived ? "opacity-60" : ""}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: acc.color }}
                  />
                  <div>
                    <h3 className="text-sm font-semibold">{acc.name}</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {acc.institution || ACCOUNT_TYPE_LABELS[acc.type] || acc.type}
                    </p>
                  </div>
                </div>
                <Badge tone={acc.isArchived ? "neutral" : "info"}>
                  {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                </Badge>
              </div>

              <div className="mt-5">
                <p className="text-[11px] uppercase tracking-wider text-zinc-400">Saldo atual</p>
                <p className="tabular-money mt-0.5 text-2xl font-semibold">
                  {formatBRL(acc.currentBalanceCents)}
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Saldo inicial: {formatBRL(acc.initialBalanceCents)}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => loadAccountStatement(acc)}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Extrato
                </Button>
                <Button size="sm" variant="ghost" onClick={() => openEditAccount(acc)}>
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => toggleArchive(acc)}>
                  {acc.isArchived ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" /> Restaurar
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" /> Arquivar
                    </>
                  )}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Historico de Transferencias */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold">Historico de Transferencias</h2>
        {transfers.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Nenhuma transferencia entre contas registrada ainda.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {transfers.map((tr) => (
              <div key={tr.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <p className="font-medium text-zinc-900 dark:text-zinc-100">{tr.description}</p>
                  <p className="text-zinc-500">{formatDateBR(tr.occurredAt)}</p>
                </div>
                <span className="tabular-money font-semibold text-zinc-700 dark:text-zinc-200">
                  {formatBRL(tr.amountCents)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Modal Criar/Editar Conta */}
      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title={editingAccount ? "Editar conta" : "Nova conta financeira"}
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <Field label="Nome da conta">
            <input
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Ex: Nubank Principal, Carteira..."
              className={inputClassName}
            />
          </Field>

          <Field label="Instituicao / Banco">
            <input
              value={accInstitution}
              onChange={(e) => setAccInstitution(e.target.value)}
              placeholder="Ex: Nubank, Itau, XP..."
              className={inputClassName}
            />
          </Field>

          {!editingAccount && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tipo de conta">
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value)}
                  className={inputClassName}
                >
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Saldo inicial (R$)">
                <input
                  value={accBalance}
                  onChange={(e) => setAccBalance(e.target.value)}
                  placeholder="0,00"
                  className={inputClassName}
                />
              </Field>
            </div>
          )}

          <Field label="Cor de identificacao">
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccColor(c)}
                  className={`h-7 w-7 rounded-full border-2 transition ${
                    accColor === c ? "scale-110 border-zinc-950 dark:border-white" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAccountModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingAcc}>
              {editingAccount ? "Salvar" : "Criar conta"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Transferencia */}
      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Transferencia entre contas proprias"
        description="Nao altera receitas nem despesas no consolidado financeiro."
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <Field label="Conta de origem">
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className={inputClassName}
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatBRL(a.currentBalanceCents)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Conta de destino">
            <select
              value={toId}
              onChange={(e) => setToId(e.target.value)}
              className={inputClassName}
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatBRL(a.currentBalanceCents)})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor (R$)">
              <input
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="0,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Data">
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Descricao (opcional)">
            <input
              value={transferDesc}
              onChange={(e) => setTransferDesc(e.target.value)}
              placeholder="Ex: Reserva mensal"
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTransferModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingTransfer}>
              Confirmar transferencia
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Extrato Individual */}
      <Modal
        open={Boolean(statementAcc)}
        onClose={() => setStatementAcc(null)}
        title={`Extrato — ${statementAcc?.name ?? ""}`}
        description={`Saldo atual: ${formatBRL(statementAcc?.currentBalanceCents)}`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={statementFrom}
              onChange={(e) => {
                setStatementFrom(e.target.value);
                if (statementAcc) loadAccountStatement(statementAcc, e.target.value, statementTo);
              }}
              className={`${inputClassName} w-auto text-xs`}
            />
            <span className="text-xs text-zinc-500">ate</span>
            <input
              type="date"
              value={statementTo}
              onChange={(e) => {
                setStatementTo(e.target.value);
                if (statementAcc) loadAccountStatement(statementAcc, statementFrom, e.target.value);
              }}
              className={`${inputClassName} w-auto text-xs`}
            />
          </div>

          {loadingStatement ? (
            <p className="text-xs text-zinc-500">Carregando extrato...</p>
          ) : statementTxs.length === 0 ? (
            <p className="text-xs text-zinc-500">Nenhuma movimentacao nesta conta no periodo.</p>
          ) : (
            <div className="max-h-72 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
              {statementTxs.map((tx) => {
                const isPlus = tx.type === "INCOME" || tx.type === "TRANSFER_IN";
                return (
                  <div key={tx.id} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <p className="font-medium">{tx.description}</p>
                      <p className="text-zinc-500">{formatDateBR(tx.occurredAt)}</p>
                    </div>
                    <span
                      className={`tabular-money font-semibold ${
                        isPlus ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {isPlus ? "+" : "-"}
                      {formatBRL(tx.amountCents)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
