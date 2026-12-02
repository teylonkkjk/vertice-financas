"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  CreditCard as CreditCardIcon,
  ShoppingBag,
  CheckCircle2,
  Pencil,
  CalendarClock,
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
import { COLOR_PALETTE, STATEMENT_STATUS_LABELS } from "@/lib/constants";

interface CategoryItem {
  id: string;
  name: string;
  type: string;
}

interface AccountItem {
  id: string;
  name: string;
  currentBalanceCents: string;
}

interface StatementItem {
  id: string;
  referenceYear: number;
  referenceMonth: number;
  closingDate: string;
  dueDate: string;
  totalCents: string;
  paidCents: string;
  status: string;
  installments: Array<{
    id: string;
    installmentNumber: number;
    amountCents: string;
    purchase: {
      id: string;
      description: string;
      installmentsCount: number;
      purchasedAt: string;
      category: { name: string } | null;
    };
  }>;
}

interface PurchaseItem {
  id: string;
  description: string;
  totalAmountCents: string;
  installmentsCount: number;
  purchasedAt: string;
  category: { name: string } | null;
  installments: Array<{
    id: string;
    installmentNumber: number;
    amountCents: string;
    statement: {
      referenceYear: number;
      referenceMonth: number;
      dueDate: string;
      status: string;
    };
  }>;
}

interface CreditCardItem {
  id: string;
  name: string;
  institution: string;
  brand: string;
  color: string;
  limitCents: string;
  committedLimitCents: string;
  availableLimitCents: string;
  closingDay: number;
  dueDay: number;
  statements: StatementItem[];
  purchases?: PurchaseItem[];
}

export default function CartoesPage() {
  const { toast } = useToast();

  const [cards, setCards] = useState<CreditCardItem[]>([]);
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Criar/Editar Cartao
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCardItem | null>(null);
  const [cardName, setCardName] = useState("");
  const [cardInstitution, setCardInstitution] = useState("");
  const [cardBrand, setCardBrand] = useState("Mastercard");
  const [cardLimit, setCardLimit] = useState("");
  const [cardClosingDay, setCardClosingDay] = useState(10);
  const [cardDueDay, setCardDueDay] = useState(17);
  const [cardColor, setCardColor] = useState("#1E293B");
  const [savingCard, setSavingCard] = useState(false);

  // Modal Nova Compra
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [purchaseCardId, setPurchaseCardId] = useState("");
  const [purchaseDesc, setPurchaseDesc] = useState("");
  const [purchaseAmount, setPurchaseAmount] = useState("");
  const [purchaseInstallments, setPurchaseInstallments] = useState(1);
  const [purchaseDate, setPurchaseDate] = useState(() => toIsoDateInput());
  const [purchaseCategoryId, setPurchaseCategoryId] = useState("");
  const [purchaseNotes, setPurchaseNotes] = useState("");
  const [savingPurchase, setSavingPurchase] = useState(false);

  // Modal Pagar Fatura
  const [payStatementTarget, setPayStatementTarget] = useState<StatementItem | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => toIsoDateInput());
  const [savingPay, setSavingPay] = useState(false);

  const fetchAll = useCallback(async () => {
    const [cardsRes, accRes, catRes] = await Promise.all([
      apiFetch<{ cards: CreditCardItem[] }>("/api/v1/cards"),
      apiFetch<{ accounts: AccountItem[] }>("/api/v1/accounts"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories?type=EXPENSE"),
    ]);
    return {
      cards: cardsRes.cards,
      accounts: accRes.accounts,
      categories: catRes.categories,
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setCards(res.cards);
        setAccounts(res.accounts);
        setCategories(res.categories);
        if (res.cards[0]) {
          setSelectedCardId((prev) => prev || res.cards[0].id);
        }
        if (res.accounts[0]) {
          setPayAccountId((prev) => prev || res.accounts[0].id);
        }
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar cartoes.");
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
      setCards(res.cards);
      setAccounts(res.accounts);
      setCategories(res.categories);
      if (res.cards[0] && !res.cards.some((c) => c.id === selectedCardId)) {
        setSelectedCardId(res.cards[0].id);
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar cartoes.");
    } finally {
      setLoading(false);
    }
  }

  function openNewCard() {
    setEditingCard(null);
    setCardName("");
    setCardInstitution("");
    setCardBrand("Mastercard");
    setCardLimit("");
    setCardClosingDay(10);
    setCardDueDay(17);
    setCardColor("#820AD1");
    setCardModalOpen(true);
  }

  function openEditCard(card: CreditCardItem) {
    setEditingCard(card);
    setCardName(card.name);
    setCardInstitution(card.institution);
    setCardBrand(card.brand);
    setCardLimit(centsToInputBRL(card.limitCents));
    setCardClosingDay(card.closingDay);
    setCardDueDay(card.dueDay);
    setCardColor(card.color);
    setCardModalOpen(true);
  }

  async function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    setSavingCard(true);
    try {
      const payload = {
        name: cardName,
        institution: cardInstitution,
        brand: cardBrand,
        color: cardColor,
        limitCents: cardLimit,
        closingDay: Number(cardClosingDay),
        dueDay: Number(cardDueDay),
      };
      if (editingCard) {
        await apiFetch(`/api/v1/cards/${editingCard.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast({ type: "success", title: "Cartao atualizado!" });
      } else {
        const res = await apiFetch<{ card: CreditCardItem }>("/api/v1/cards", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSelectedCardId(res.card.id);
        toast({ type: "success", title: "Cartao cadastrado!" });
      }
      setCardModalOpen(false);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao salvar cartao",
        description: err instanceof Error ? err.message : "Verifique os campos.",
      });
    } finally {
      setSavingCard(false);
    }
  }

  async function handleSavePurchase(e: React.FormEvent) {
    e.preventDefault();
    setSavingPurchase(true);
    try {
      await apiFetch(`/api/v1/cards/${purchaseCardId}/purchases`, {
        method: "POST",
        body: JSON.stringify({
          categoryId: purchaseCategoryId || null,
          description: purchaseDesc,
          totalAmountCents: purchaseAmount,
          installmentsCount: Number(purchaseInstallments),
          purchasedAt: `${purchaseDate}T12:00:00.000Z`,
          notes: purchaseNotes || null,
        }),
      });
      toast({
        type: "success",
        title: "Compra registrada no cartao!",
        description: "Parcelas distribuidas nas respectivas faturas.",
      });
      setPurchaseModalOpen(false);
      setPurchaseDesc("");
      setPurchaseAmount("");
      setPurchaseInstallments(1);
      setPurchaseNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao registrar compra",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSavingPurchase(false);
    }
  }

  async function handlePayStatement(e: React.FormEvent) {
    e.preventDefault();
    if (!payStatementTarget) return;
    setSavingPay(true);
    try {
      await apiFetch(`/api/v1/cards/statements/${payStatementTarget.id}/pay`, {
        method: "POST",
        body: JSON.stringify({
          accountId: payAccountId,
          amountCents: payAmount,
          paidAt: `${payDate}T12:00:00.000Z`,
        }),
      });
      toast({
        type: "success",
        title: "Fatura paga!",
        description: "Limite liberado e saldo da conta atualizado sem dupla contagem.",
      });
      setPayStatementTarget(null);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao pagar fatura",
        description: err instanceof Error ? err.message : "Verifique o saldo ou valor.",
      });
    } finally {
      setSavingPay(false);
    }
  }

  const selectedCard = cards.find((c) => c.id === selectedCardId) ?? cards[0] ?? null;
  const futureInstallments =
    selectedCard?.purchases?.flatMap((p) =>
      p.installments
        .filter((inst) => inst.statement.status !== "PAID" && p.installmentsCount > 1)
        .map((inst) => ({
          id: inst.id,
          description: p.description,
          installmentLabel: `${inst.installmentNumber}/${p.installmentsCount}`,
          amountCents: inst.amountCents,
          dueDate: inst.statement.dueDate,
          competence: `${String(inst.statement.referenceMonth).padStart(2, "0")}/${inst.statement.referenceYear}`,
        }))
    ) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartoes de Credito"
        description="Gerencie limites, compras parceladas, faturas abertas e pagamentos sem duplicidade."
        actions={
          <>
            {cards.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPurchaseCardId(selectedCard?.id ?? cards[0].id);
                  setPurchaseModalOpen(true);
                }}
              >
                <ShoppingBag className="h-4 w-4" />
                Registrar compra
              </Button>
            )}
            <Button size="sm" onClick={openNewCard}>
              <Plus className="h-4 w-4" />
              Novo cartao
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : cards.length === 0 ? (
        <EmptyState
          icon={<CreditCardIcon className="h-5 w-5" />}
          title="Nenhum cartao cadastrado"
          description="Adicione seus cartoes de credito para acompanhar faturas, parcelas futuras e limite disponivel."
          action={
            <Button size="sm" onClick={openNewCard}>
              <Plus className="h-4 w-4" />
              Cadastrar primeiro cartao
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => {
              const limit = Number(BigInt(card.limitCents));
              const committed = Number(BigInt(card.committedLimitCents));
              const pct = limit > 0 ? Math.min(100, Math.round((committed / limit) * 100)) : 0;
              const isSelected = selectedCard?.id === card.id;
              return (
                <div
                  key={card.id}
                  onClick={() => setSelectedCardId(card.id)}
                  className={`cursor-pointer rounded-2xl border p-5 transition ${
                    isSelected
                      ? "border-zinc-950 ring-2 ring-zinc-950/10 dark:border-emerald-500 dark:ring-emerald-500/20"
                      : "border-zinc-200/80 dark:border-zinc-800/80"
                  } bg-white dark:bg-zinc-900/80`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: card.color }}
                      >
                        <CreditCardIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold">{card.name}</h3>
                        <p className="text-xs text-zinc-500">
                          {card.institution} • {card.brand}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditCard(card);
                      }}
                      className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500">Limite disponivel</span>
                      <span className="tabular-money font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatBRL(card.availableLimitCents)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: card.color }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-zinc-500">
                      <span>Comprometido: {formatBRL(card.committedLimitCents)}</span>
                      <span>Total: {formatBRL(card.limitCents)}</span>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      Fecha dia {card.closingDay} • Vence dia {card.dueDay}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedCard && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Faturas */}
              <Card>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">Faturas — {selectedCard.name}</h2>
                    <p className="text-xs text-zinc-500">Faturas abertas, fechadas e pagas</p>
                  </div>
                </div>
                {selectedCard.statements.length === 0 ? (
                  <p className="text-xs text-zinc-500">Nenhuma fatura gerada para este cartao.</p>
                ) : (
                  <div className="space-y-3">
                    {selectedCard.statements.map((st) => {
                      const remaining = BigInt(st.totalCents) - BigInt(st.paidCents);
                      const isPaid = st.status === "PAID" || remaining <= 0n;
                      return (
                        <div
                          key={st.id}
                          className="rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold">
                                  Fatura {String(st.referenceMonth).padStart(2, "0")}/
                                  {st.referenceYear}
                                </span>
                                <Badge tone={isPaid ? "success" : "warning"}>
                                  {STATEMENT_STATUS_LABELS[st.status] ?? st.status}
                                </Badge>
                              </div>
                              <p className="text-[11px] text-zinc-500">
                                Fecha: {formatDateBR(st.closingDate)} • Vence:{" "}
                                {formatDateBR(st.dueDate)}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="tabular-money text-sm font-semibold">
                                {formatBRL(st.totalCents)}
                              </p>
                              {!isPaid && (
                                <p className="text-[11px] text-amber-600">
                                  Restante: {formatBRL(remaining)}
                                </p>
                              )}
                            </div>
                          </div>

                          {st.installments.length > 0 && (
                            <div className="mt-3 space-y-1 border-t border-zinc-100 pt-2 text-xs dark:border-zinc-800">
                              {st.installments.map((inst) => (
                                <div key={inst.id} className="flex justify-between text-zinc-600 dark:text-zinc-300">
                                  <span>
                                    {inst.purchase.description} ({inst.installmentNumber}/
                                    {inst.purchase.installmentsCount})
                                  </span>
                                  <span className="tabular-money">{formatBRL(inst.amountCents)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {!isPaid && (
                            <div className="mt-3 flex justify-end">
                              <Button
                                size="sm"
                                onClick={() => {
                                  setPayStatementTarget(st);
                                  setPayAmount(centsToInputBRL(remaining));
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Pagar fatura
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {/* Historico de Compras e Parcelas Futuras */}
              <div className="space-y-6">
                <Card>
                  <div className="mb-3 flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-amber-600" />
                    <h2 className="text-sm font-semibold">Compras Parceladas Futuras</h2>
                  </div>
                  {futureInstallments.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhuma parcela futura pendente.</p>
                  ) : (
                    <div className="max-h-60 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                      {futureInstallments.map((item) => (
                        <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                          <div>
                            <p className="font-medium">
                              {item.description} ({item.installmentLabel})
                            </p>
                            <p className="text-zinc-500">
                              Fatura {item.competence} • Venc: {formatDateBR(item.dueDate)}
                            </p>
                          </div>
                          <span className="tabular-money font-semibold">
                            {formatBRL(item.amountCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <h2 className="mb-3 text-sm font-semibold">Historico de Compras</h2>
                  {!selectedCard.purchases || selectedCard.purchases.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhuma compra registrada neste cartao.</p>
                  ) : (
                    <div className="max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                      {selectedCard.purchases.map((p) => (
                        <div key={p.id} className="flex items-center justify-between py-2 text-xs">
                          <div>
                            <p className="font-medium">{p.description}</p>
                            <p className="text-zinc-500">
                              {formatDateBR(p.purchasedAt)} • {p.category?.name ?? "Sem categoria"} •{" "}
                              {p.installmentsCount}x
                            </p>
                          </div>
                          <span className="tabular-money font-semibold">
                            {formatBRL(p.totalAmountCents)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Criar/Editar Cartao */}
      <Modal
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        title={editingCard ? "Editar cartao" : "Novo cartao de credito"}
      >
        <form onSubmit={handleSaveCard} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do cartao">
              <input
                required
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder="Ex: Ultravioleta, Black..."
                className={inputClassName}
              />
            </Field>
            <Field label="Banco / Emissor">
              <input
                required
                value={cardInstitution}
                onChange={(e) => setCardInstitution(e.target.value)}
                placeholder="Ex: Nubank, Itau..."
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bandeira">
              <select
                value={cardBrand}
                onChange={(e) => setCardBrand(e.target.value)}
                className={inputClassName}
              >
                <option value="Mastercard">Mastercard</option>
                <option value="Visa">Visa</option>
                <option value="Elo">Elo</option>
                <option value="American Express">American Express</option>
                <option value="Hipercard">Hipercard</option>
              </select>
            </Field>
            <Field label="Limite total (R$)">
              <input
                required
                value={cardLimit}
                onChange={(e) => setCardLimit(e.target.value)}
                placeholder="5.000,00"
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Dia de fechamento">
              <input
                type="number"
                min={1}
                max={31}
                required
                value={cardClosingDay}
                onChange={(e) => setCardClosingDay(Number(e.target.value))}
                className={inputClassName}
              />
            </Field>
            <Field label="Dia de vencimento">
              <input
                type="number"
                min={1}
                max={31}
                required
                value={cardDueDay}
                onChange={(e) => setCardDueDay(Number(e.target.value))}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Cor do cartao">
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCardColor(c)}
                  className={`h-7 w-7 rounded-full border-2 ${
                    cardColor === c ? "border-zinc-950 dark:border-white" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCardModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingCard}>
              Salvar cartao
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Compra no Cartao */}
      <Modal
        open={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        title="Registrar compra no cartao"
      >
        <form onSubmit={handleSavePurchase} className="space-y-4">
          <Field label="Cartao">
            <select
              value={purchaseCardId}
              onChange={(e) => setPurchaseCardId(e.target.value)}
              className={inputClassName}
            >
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Disp: {formatBRL(c.availableLimitCents)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Descricao da compra">
            <input
              required
              value={purchaseDesc}
              onChange={(e) => setPurchaseDesc(e.target.value)}
              placeholder="Ex: Notebook, Supermercado..."
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Valor total (R$)">
              <input
                required
                value={purchaseAmount}
                onChange={(e) => setPurchaseAmount(e.target.value)}
                placeholder="0,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Parcelas">
              <input
                type="number"
                min={1}
                max={48}
                required
                value={purchaseInstallments}
                onChange={(e) => setPurchaseInstallments(Number(e.target.value))}
                className={inputClassName}
              />
            </Field>
            <Field label="Data da compra">
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Categoria">
            <select
              value={purchaseCategoryId}
              onChange={(e) => setPurchaseCategoryId(e.target.value)}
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
          <Field label="Observacoes">
            <input
              value={purchaseNotes}
              onChange={(e) => setPurchaseNotes(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPurchaseModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingPurchase}>
              Registrar compra
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Pagar Fatura */}
      <Modal
        open={Boolean(payStatementTarget)}
        onClose={() => setPayStatementTarget(null)}
        title="Pagar fatura do cartao"
        description="O valor sera debitado da conta selecionada e liberara o limite."
      >
        <form onSubmit={handlePayStatement} className="space-y-4">
          <Field label="Conta para debito">
            <select
              required
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              className={inputClassName}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatBRL(a.currentBalanceCents)})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor do pagamento (R$)">
              <input
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayStatementTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingPay}>
              Confirmar pagamento
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
