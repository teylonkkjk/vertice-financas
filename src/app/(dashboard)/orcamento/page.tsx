"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, PieChart as PieChartIcon, Trash2, AlertTriangle, Tag } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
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
import { centsToFloatForChart, centsToInputBRL, formatBRL } from "@/lib/format";
import { COLOR_PALETTE } from "@/lib/constants";

interface CategoryItem {
  id: string;
  name: string;
  color: string;
}

interface BudgetItem {
  id: string;
  categoryId: string;
  year: number;
  month: number;
  limitCents: string;
  spentCents: string;
  remainingCents: string;
  consumedPercent: number;
  isExceeded: boolean;
  category: CategoryItem;
}

const MONTHS = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function OrcamentoPage() {
  const { toast } = useToast();
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Orcamento
  const [modalOpen, setModalOpen] = useState(false);
  const [catId, setCatId] = useState("");
  const [limitValue, setLimitValue] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Nova Categoria Personalizada
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("#059669");
  const [savingCat, setSavingCat] = useState(false);

  const fetchAll = useCallback(async () => {
    const [bRes, cRes] = await Promise.all([
      apiFetch<{ budgets: BudgetItem[] }>(`/api/v1/budgets?year=${year}&month=${month}`),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories?type=EXPENSE"),
    ]);
    return { budgets: bRes.budgets, categories: cRes.categories };
  }, [year, month]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        setBudgets(res.budgets);
        setCategories(res.categories);
        if (res.categories[0]) {
          setCatId((prev) => prev || res.categories[0].id);
        }
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar orcamentos.");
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
      setBudgets(res.budgets);
      setCategories(res.categories);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar orcamentos.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/budgets", {
        method: "POST",
        body: JSON.stringify({
          categoryId: catId,
          year,
          month,
          limitCents: limitValue,
        }),
      });
      toast({ type: "success", title: "Orcamento definido!" });
      setModalOpen(false);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao salvar orcamento",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteBudget(id: string) {
    try {
      await apiFetch(`/api/v1/budgets/${id}`, { method: "DELETE" });
      toast({ type: "success", title: "Limite removido." });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao remover",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setSavingCat(true);
    try {
      const res = await apiFetch<{ category: CategoryItem }>("/api/v1/categories", {
        method: "POST",
        body: JSON.stringify({
          name: newCatName,
          type: "EXPENSE",
          color: newCatColor,
          icon: "tag",
        }),
      });
      toast({ type: "success", title: "Categoria criada!" });
      setCatModalOpen(false);
      setNewCatName("");
      setCatId(res.category.id);
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao criar categoria",
        description: err instanceof Error ? err.message : "Verifique o nome.",
      });
    } finally {
      setSavingCat(false);
    }
  }

  const totalPlanned = budgets.reduce((s, b) => s + BigInt(b.limitCents), 0n);
  const totalSpent = budgets.reduce((s, b) => s + BigInt(b.spentCents), 0n);
  const totalPct =
    totalPlanned > 0n ? Number((totalSpent * 100n) / totalPlanned) : 0;

  const chartData = budgets.map((b) => ({
    name: b.category.name,
    Planejado: centsToFloatForChart(b.limitCents),
    Realizado: centsToFloatForChart(b.spentCents),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Planejamento e Orcamento"
        description="Defina limites por categoria e receba alertas automaticos em 50%, 75%, 90% e 100%."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setCatModalOpen(true)}>
              <Tag className="h-4 w-4" />
              Nova categoria
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setLimitValue("");
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Definir limite
            </Button>
          </>
        }
      />

      {/* Navegacao Historica de Mes/Ano */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
          className={`${inputClassName} w-auto`}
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
          className={`${inputClassName} w-28`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-zinc-500">Total Planejado</p>
          <p className="tabular-money mt-1 text-2xl font-semibold">{formatBRL(totalPlanned)}</p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500">Total Realizado</p>
          <p className="tabular-money mt-1 text-2xl font-semibold text-amber-600">
            {formatBRL(totalSpent)}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-zinc-500">Comprometimento Geral</p>
          <p className="tabular-money mt-1 text-2xl font-semibold">{totalPct}%</p>
        </Card>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={<PieChartIcon className="h-5 w-5" />}
          title="Nenhum orcamento para este mes"
          description="Defina limites de gastos por categoria para acompanhar seu ritmo mensal."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Definir primeiro limite
            </Button>
          }
        />
      ) : (
        <>
          <Card>
            <h2 className="mb-4 text-sm font-semibold">Planejado vs Realizado</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) => formatBRL(Math.round(Number(val ?? 0) * 100))}
                  />
                  <Bar dataKey="Planejado" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Realizado" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            {budgets.map((b) => {
              const barPct = Math.min(100, b.consumedPercent);
              const barColor =
                b.consumedPercent >= 100
                  ? "#DC2626"
                  : b.consumedPercent >= 90
                    ? "#EA580C"
                    : b.consumedPercent >= 75
                      ? "#D97706"
                      : "#059669";

              return (
                <Card key={b.id}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: b.category.color }}
                      />
                      <h3 className="text-sm font-semibold">{b.category.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.consumedPercent >= 90 && (
                        <Badge tone={b.isExceeded ? "danger" : "warning"}>
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          {b.consumedPercent}%
                        </Badge>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setCatId(b.categoryId);
                          setLimitValue(centsToInputBRL(b.limitCents));
                          setModalOpen(true);
                        }}
                        className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        Ajustar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteBudget(b.id)}
                        className="rounded-md p-1 text-zinc-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="tabular-money font-semibold">
                        Gasto: {formatBRL(b.spentCents)}
                      </span>
                      <span className="tabular-money text-zinc-500">
                        Limite: {formatBRL(b.limitCents)}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${barPct}%`, backgroundColor: barColor }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-zinc-500">
                      <span>{b.consumedPercent}% consumido</span>
                      <span>
                        {b.isExceeded
                          ? `Excedido em ${formatBRL(BigInt(b.spentCents) - BigInt(b.limitCents))}`
                          : `Disponivel: ${formatBRL(b.remainingCents)}`}
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Definir Limite */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Definir orcamento (${MONTHS[month - 1]}/${year})`}
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          <Field label="Categoria de despesa">
            <select
              required
              value={catId}
              onChange={(e) => setCatId(e.target.value)}
              className={inputClassName}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Limite mensal (R$)">
            <input
              required
              value={limitValue}
              onChange={(e) => setLimitValue(e.target.value)}
              placeholder="1.000,00"
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar limite
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Nova Categoria */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Nova categoria personalizada de despesa"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <Field label="Nome da categoria">
            <input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Ex: Pets, Impostos..."
              className={inputClassName}
            />
          </Field>
          <Field label="Cor">
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewCatColor(c)}
                  className={`h-7 w-7 rounded-full border-2 ${
                    newCatColor === c ? "border-zinc-950 dark:border-white" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingCat}>
              Criar categoria
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
