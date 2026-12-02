"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Target, Pause, Play, CheckCircle2, Trash2, PiggyBank } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
import {
  centsToFloatForChart,
  formatBRL,
  formatDateBR,
  toIsoDateInput,
} from "@/lib/format";
import { GOAL_STATUS_LABELS } from "@/lib/constants";

interface GoalContribution {
  id: string;
  amountCents: string;
  occurredAt: string;
  notes: string | null;
}

interface GoalItem {
  id: string;
  name: string;
  description: string | null;
  category: string;
  targetCents: string;
  currentCents: string;
  deadline: string | null;
  status: "ACTIVE" | "PAUSED" | "COMPLETED";
  createdAt: string;
  progressPercent: number;
  remainingCents: string;
  estimatedMonthlyPaceCents: string;
  estimatedMonthsToComplete: number | null;
  contributions: GoalContribution[];
}

export default function MetasPage() {
  const { toast } = useToast();

  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Criar Meta
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Reserva de Emergencia");
  const [targetValue, setTargetValue] = useState("");
  const [initialValue, setInitialValue] = useState("0,00");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal Contribuicao
  const [contribGoal, setContribGoal] = useState<GoalItem | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribDate, setContribDate] = useState(() => toIsoDateInput());
  const [contribNotes, setContribNotes] = useState("");
  const [savingContrib, setSavingContrib] = useState(false);

  const fetchAll = useCallback(async () => {
    const res = await apiFetch<{ goals: GoalItem[] }>("/api/v1/goals");
    return res.goals;
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) {
          setGoals(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar metas.");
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
      setGoals(await fetchAll());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar metas.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/v1/goals", {
        method: "POST",
        body: JSON.stringify({
          name,
          description: description || null,
          category,
          targetCents: targetValue,
          currentCents: initialValue || "0",
          deadline: deadline ? `${deadline}T12:00:00.000Z` : null,
        }),
      });
      toast({ type: "success", title: "Meta criada!" });
      setCreateOpen(false);
      setName("");
      setDescription("");
      setTargetValue("");
      setInitialValue("0,00");
      setDeadline("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao criar meta",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!contribGoal) return;
    setSavingContrib(true);
    try {
      await apiFetch(`/api/v1/goals/${contribGoal.id}/contributions`, {
        method: "POST",
        body: JSON.stringify({
          amountCents: contribAmount,
          occurredAt: `${contribDate}T12:00:00.000Z`,
          notes: contribNotes || null,
        }),
      });
      toast({ type: "success", title: "Contribuicao registrada na meta!" });
      setContribGoal(null);
      setContribAmount("");
      setContribNotes("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao contribuir",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setSavingContrib(false);
    }
  }

  async function updateStatus(goal: GoalItem, status: "ACTIVE" | "PAUSED" | "COMPLETED") {
    try {
      await apiFetch(`/api/v1/goals/${goal.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast({ type: "success", title: `Meta ${GOAL_STATUS_LABELS[status].toLowerCase()}.` });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao atualizar meta",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/v1/goals/${id}`, { method: "DELETE" });
      toast({ type: "success", title: "Meta excluida." });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao excluir meta",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas Financeiras"
        description="Crie objetivos, acompanhe o progresso acumulado e veja previsoes baseadas no seu ritmo."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nova meta
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title="Nenhuma meta cadastrada"
          description="Defina objetivos como reserva de emergencia, viagem, carro ou quitacao de dividas."
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Criar primeira meta
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {goals.map((goal) => {
            let cumulative = 0n;
            const evolutionData = goal.contributions.map((c) => {
              cumulative += BigInt(c.amountCents);
              return {
                data: formatDateBR(c.occurredAt),
                Acumulado: centsToFloatForChart(cumulative),
              };
            });

            return (
              <Card key={goal.id} className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold">{goal.name}</h3>
                      <Badge
                        tone={
                          goal.status === "COMPLETED"
                            ? "success"
                            : goal.status === "PAUSED"
                              ? "warning"
                              : "info"
                        }
                      >
                        {GOAL_STATUS_LABELS[goal.status]}
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-500">
                      {goal.category}
                      {goal.deadline ? ` • Prazo: ${formatDateBR(goal.deadline)}` : ""}
                    </p>
                    {goal.description && (
                      <p className="mt-1 text-xs text-zinc-400">{goal.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {goal.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(goal, "PAUSED")}
                        title="Pausar"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Pause className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {goal.status === "PAUSED" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(goal, "ACTIVE")}
                        title="Retomar"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {goal.status !== "COMPLETED" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(goal, "COMPLETED")}
                        title="Concluir"
                        className="rounded-lg p-1.5 text-zinc-400 hover:text-emerald-600"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(goal.id)}
                      title="Excluir"
                      className="rounded-lg p-1.5 text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="tabular-money font-semibold text-emerald-600 dark:text-emerald-400">
                      Acumulado: {formatBRL(goal.currentCents)}
                    </span>
                    <span className="tabular-money text-zinc-500">
                      Meta: {formatBRL(goal.targetCents)}
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${goal.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] text-zinc-500">
                    <span>{goal.progressPercent}% concluido</span>
                    <span>Falta: {formatBRL(goal.remainingCents)}</span>
                  </div>
                </div>

                {goal.estimatedMonthsToComplete !== null && goal.status !== "COMPLETED" && (
                  <p className="rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600 dark:bg-zinc-950/60 dark:text-zinc-300">
                    Ritmo medio: <strong>{formatBRL(goal.estimatedMonthlyPaceCents)}/mes</strong> — previsao estimada de{" "}
                    <strong>{goal.estimatedMonthsToComplete} mes(es)</strong> para concluir.
                  </p>
                )}

                {evolutionData.length > 1 && (
                  <div className="h-32 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={evolutionData}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.12} />
                        <XAxis dataKey="data" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip
                          formatter={(val: unknown) =>
                            formatBRL(Math.round(Number(val ?? 0) * 100))
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="Acumulado"
                          stroke="#059669"
                          fill="#059669"
                          fillOpacity={0.15}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {goal.status !== "COMPLETED" && (
                  <div className="flex justify-end">
                    <Button size="sm" onClick={() => setContribGoal(goal)}>
                      <PiggyBank className="h-3.5 w-3.5" />
                      Adicionar contribuicao
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Criar Meta */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nova meta financeira">
        <form onSubmit={handleCreate} className="space-y-4">
          <Field label="Nome da meta">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Reserva de Emergencia, Carro, Viagem..."
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Categoria">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClassName}
              >
                <option value="Reserva de Emergencia">Reserva de Emergencia</option>
                <option value="Viagem">Viagem</option>
                <option value="Veiculo">Comprar um carro</option>
                <option value="Imovel">Comprar uma casa</option>
                <option value="Economia">Economizar valor</option>
                <option value="Quitacao">Quitar divida</option>
              </select>
            </Field>
            <Field label="Prazo desejado (opcional)">
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor desejado (R$)">
              <input
                required
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder="15.000,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Valor ja acumulado (R$)">
              <input
                value={initialValue}
                onChange={(e) => setInitialValue(e.target.value)}
                placeholder="0,00"
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Descricao">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Criar meta
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Contribuicao */}
      <Modal
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={`Contribuir para ${contribGoal?.name ?? ""}`}
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor da contribuicao (R$)">
              <input
                required
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
                placeholder="500,00"
                className={inputClassName}
              />
            </Field>
            <Field label="Data">
              <input
                type="date"
                required
                value={contribDate}
                onChange={(e) => setContribDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Observacoes">
            <input
              value={contribNotes}
              onChange={(e) => setContribNotes(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setContribGoal(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingContrib}>
              Registrar contribuicao
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
