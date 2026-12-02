"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  User,
  Lock,
  Tags,
  Download,
  Upload,
  Trash2,
  Plus,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  LoadingGrid,
  Modal,
  PageHeader,
  inputClassName,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import { apiFetch } from "@/lib/api-client";
import { COLOR_PALETTE } from "@/lib/constants";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  currency: "BRL" | "USD" | "EUR";
  dateFormat: "DD/MM/YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";
  timezone: string;
  theme: ThemeMode;
  notificationPrefs: string;
  reportPrefs: string;
}

interface CategoryItem {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  color: string;
  isSystem: boolean;
}

export default function ConfiguracoesPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  // Profile fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [currency, setCurrency] = useState<"BRL" | "USD" | "EUR">("BRL");
  const [dateFormat, setDateFormat] = useState<"DD/MM/YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY">("DD/MM/YYYY");
  const [timezone, setTimezone] = useState("America/Fortaleza");
  const [billDueDays, setBillDueDays] = useState(3);
  const [budgetAlerts, setBudgetAlerts] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(false);
  const [defaultReportPeriod, setDefaultReportPeriod] = useState("month");
  const [savingProfile, setSavingProfile] = useState(false);

  // Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // New Category
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [catColor, setCatColor] = useState("#059669");
  const [savingCat, setSavingCat] = useState(false);

  // Backup restore & LGPD delete
  const [restoring, setRestoring] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const hydrateUser = useCallback((u: UserProfile) => {
    setName(u.name);
    setEmail(u.email);
    setAvatarUrl(u.avatarUrl ?? "");
    setCurrency(u.currency);
    setDateFormat(u.dateFormat);
    setTimezone(u.timezone);
    try {
      const nPrefs = JSON.parse(u.notificationPrefs);
      if (typeof nPrefs.billDueDays === "number") setBillDueDays(nPrefs.billDueDays);
      if (typeof nPrefs.budgetAlerts === "boolean") setBudgetAlerts(nPrefs.budgetAlerts);
      if (typeof nPrefs.emailAlerts === "boolean") setEmailAlerts(nPrefs.emailAlerts);
    } catch {}
    try {
      const rPrefs = JSON.parse(u.reportPrefs);
      if (typeof rPrefs.defaultPeriod === "string") setDefaultReportPeriod(rPrefs.defaultPeriod);
    } catch {}
  }, []);

  const fetchAll = useCallback(async () => {
    const [meRes, catRes] = await Promise.all([
      apiFetch<{ user: UserProfile }>("/api/v1/auth/me"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories"),
    ]);
    return { user: meRes.user, categories: catRes.categories };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (!active) return;
        if (res.user) hydrateUser(res.user);
        setCategories(res.categories);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar configuracoes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll, hydrateUser]);

  async function reload() {
    setLoading(true);
    try {
      const res = await fetchAll();
      if (res.user) hydrateUser(res.user);
      setCategories(res.categories);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar configuracoes.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch("/api/v1/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          avatarUrl: avatarUrl.trim() || null,
          currency,
          dateFormat,
          timezone,
          theme,
          notificationPrefs: { billDueDays, budgetAlerts, emailAlerts },
          reportPrefs: { defaultPeriod: defaultReportPeriod },
        }),
      });
      toast({ type: "success", title: "Configuracoes salvas!" });
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao salvar perfil",
        description: err instanceof Error ? err.message : "Verifique os campos.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiFetch("/api/v1/settings/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      toast({ type: "success", title: "Senha atualizada com sucesso!" });
      setCurrentPassword("");
      setNewPassword("");
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao alterar senha",
        description: err instanceof Error ? err.message : "Verifique a senha atual.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setSavingCat(true);
    try {
      await apiFetch("/api/v1/categories", {
        method: "POST",
        body: JSON.stringify({
          name: catName,
          type: catType,
          color: catColor,
          icon: "tag",
        }),
      });
      toast({ type: "success", title: "Categoria criada!" });
      setCatName("");
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao criar categoria",
        description: err instanceof Error ? err.message : "Verifique os dados.",
      });
    } finally {
      setSavingCat(false);
    }
  }

  async function handleDeleteCategory(id: string) {
    try {
      await apiFetch(`/api/v1/categories/${id}`, { method: "DELETE" });
      toast({ type: "success", title: "Categoria removida." });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao remover categoria",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    }
  }

  async function handleDownloadBackup() {
    const data = await apiFetch<Record<string, unknown>>("/api/v1/backup");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vertice_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ type: "success", title: "Backup completo exportado!" });
  }

  async function handleRestoreBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiFetch<{
        restored: {
          restoredAccounts: number;
          restoredTransactions: number;
          restoredGoals: number;
          restoredInvestments: number;
        };
      }>("/api/v1/backup", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      toast({
        type: "success",
        title: "Backup restaurado!",
        description: `${res.restored.restoredAccounts} conta(s) e ${res.restored.restoredTransactions} movimentacao(oes) restauradas.`,
      });
      await reload();
    } catch (err) {
      toast({
        type: "error",
        title: "Falha ao restaurar backup",
        description: err instanceof Error ? err.message : "JSON invalido.",
      });
    } finally {
      setRestoring(false);
    }
  }

  async function handleDeleteAccountLGPD() {
    setDeletingAccount(true);
    try {
      await apiFetch("/api/v1/settings/lgpd", { method: "DELETE" });
      toast({ type: "info", title: "Conta e dados excluidos permanentemente." });
      router.push("/register");
      router.refresh();
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao excluir conta",
        description: err instanceof Error ? err.message : "Tente novamente.",
      });
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Configuracoes do Sistema"
        description="Personalize perfil, moeda, fuso horario, tema, categorias, seguranca e dados LGPD."
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={4} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Perfil e Preferencias */}
          <Card>
            <div className="mb-4 flex items-center gap-2">
              <User className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold">Perfil e Padroes Regionais</h2>
            </div>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <Field label="Nome completo">
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClassName}
                />
              </Field>
              <Field label="E-mail">
                <input disabled value={email} className={`${inputClassName} opacity-70`} />
              </Field>
              <Field label="URL da foto de perfil (opcional)">
                <input
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className={inputClassName}
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Moeda">
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as "BRL" | "USD" | "EUR")}
                    className={inputClassName}
                  >
                    <option value="BRL">Real (R$)</option>
                    <option value="USD">Dolar ($)</option>
                    <option value="EUR">Euro (€)</option>
                  </select>
                </Field>
                <Field label="Formato de data">
                  <select
                    value={dateFormat}
                    onChange={(e) =>
                      setDateFormat(e.target.value as "DD/MM/YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY")
                    }
                    className={inputClassName}
                  >
                    <option value="DD/MM/YYYY">DD/MM/AAAA</option>
                    <option value="YYYY-MM-DD">AAAA-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/AAAA</option>
                  </select>
                </Field>
                <Field label="Fuso horario">
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className={inputClassName}
                  >
                    <option value="America/Fortaleza">America/Fortaleza</option>
                    <option value="America/Sao_Paulo">America/Sao_Paulo</option>
                    <option value="America/Manaus">America/Manaus</option>
                    <option value="UTC">UTC</option>
                  </select>
                </Field>
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-xs font-semibold">Tema da interface</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: "light", label: "Claro", Icon: Sun },
                    { key: "dark", label: "Escuro", Icon: Moon },
                    { key: "system", label: "Sistema", Icon: Monitor },
                  ].map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTheme(key as ThemeMode)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium ${
                        theme === key
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                          : "border-zinc-200 dark:border-zinc-700"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                <p className="font-semibold">Preferencias de notificacoes e relatorios</p>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={budgetAlerts}
                    onChange={(e) => setBudgetAlerts(e.target.checked)}
                  />
                  Alertar ao atingir limites de orcamento (50%, 75%, 90%, 100%)
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                  />
                  Habilitar resumo por e-mail (requer SMTP em producao)
                </label>
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <Field label="Dias de antecedencia de vencimento">
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={billDueDays}
                      onChange={(e) => setBillDueDays(Number(e.target.value))}
                      className={inputClassName}
                    />
                  </Field>
                  <Field label="Periodo padrao de relatorios">
                    <select
                      value={defaultReportPeriod}
                      onChange={(e) => setDefaultReportPeriod(e.target.value)}
                      className={inputClassName}
                    >
                      <option value="month">Mensal</option>
                      <option value="annual">Anual</option>
                      <option value="cashflow">Fluxo de Caixa</option>
                    </select>
                  </Field>
                </div>
              </div>

              <Button type="submit" loading={savingProfile}>
                Salvar preferencias
              </Button>
            </form>
          </Card>

          <div className="space-y-6">
            {/* Alteracao de Senha */}
            <Card>
              <div className="mb-4 flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold">Seguranca — Alterar Senha</h2>
              </div>
              <form onSubmit={handleChangePassword} className="space-y-3">
                <Field label="Senha atual">
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
                <Field label="Nova senha (minimo 8 caracteres)">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
                <Button type="submit" loading={savingPassword}>
                  Atualizar senha
                </Button>
              </form>
            </Card>

            {/* Backup e LGPD */}
            <Card className="space-y-4">
              <h2 className="text-sm font-semibold">Backup, Portabilidade e LGPD</h2>
              <p className="text-xs text-zinc-500">
                Exporte todas as suas contas, movimentacoes, cartoes, metas e investimentos em JSON ou restaure uma copia de seguranca.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={handleDownloadBackup}>
                  <Download className="h-4 w-4" />
                  Exportar backup JSON
                </Button>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800">
                  <Upload className="h-4 w-4" />
                  {restoring ? "Restaurando..." : "Restaurar backup JSON"}
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleRestoreBackup}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <p className="mb-2 text-xs font-semibold text-red-600">Zona de Perigo (LGPD)</p>
                <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4" />
                  Excluir minha conta e dados
                </Button>
              </div>
            </Card>
          </div>

          {/* Categorias */}
          <Card className="lg:col-span-2">
            <div className="mb-4 flex items-center gap-2">
              <Tags className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold">Configuracao de Categorias</h2>
            </div>
            <form onSubmit={handleCreateCategory} className="mb-5 flex flex-wrap items-end gap-3">
              <div className="w-56">
                <Field label="Nova categoria">
                  <input
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Nome da categoria"
                    className={inputClassName}
                  />
                </Field>
              </div>
              <div className="w-40">
                <Field label="Tipo">
                  <select
                    value={catType}
                    onChange={(e) => setCatType(e.target.value as "EXPENSE" | "INCOME")}
                    className={inputClassName}
                  >
                    <option value="EXPENSE">Despesa</option>
                    <option value="INCOME">Receita</option>
                  </select>
                </Field>
              </div>
              <div className="flex items-center gap-1.5 pb-1">
                {COLOR_PALETTE.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatColor(c)}
                    className={`h-6 w-6 rounded-full border-2 ${
                      catColor === c ? "border-zinc-950 dark:border-white" : "border-transparent"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <Button type="submit" size="sm" loading={savingCat}>
                <Plus className="h-4 w-4" />
                Adicionar
              </Button>
            </form>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.name}
                    <Badge tone={cat.type === "INCOME" ? "success" : "neutral"}>
                      {cat.type === "INCOME" ? "Receita" : "Despesa"}
                    </Badge>
                  </span>
                  {!cat.isSystem && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      className="text-zinc-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Modal Confirmar Exclusao LGPD */}
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Excluir conta permanentemente"
        description="Esta acao remove todos os seus dados do banco de dados de forma irreversivel (LGPD)."
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Digite EXCLUIR abaixo para confirmar a remocao definitiva da sua conta.</span>
          </div>
          <input
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Digite EXCLUIR"
            className={inputClassName}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={deleteConfirmText !== "EXCLUIR"}
              loading={deletingAccount}
              onClick={handleDeleteAccountLGPD}
            >
              Excluir definitivamente
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
