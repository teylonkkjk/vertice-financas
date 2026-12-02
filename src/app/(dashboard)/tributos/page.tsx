"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  WifiOff,
  RefreshCw,
  CalendarPlus,
  Terminal,
  Database,
  Info,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  inputClassName,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { formatBpsPercent, formatBRL, toIsoDateInput } from "@/lib/format";

interface ReceitaStatus {
  regimeRegular: { configured: boolean; url: string | null; online: boolean; details: string };
  simplesNacional: { configured: boolean; url: string | null; online: boolean; details: string };
}

interface TaxCalculationResponse {
  source: "RECEITA_FEDERAL_API" | "MANUAL_RATES_FALLBACK";
  regime: "REGIME_REGULAR" | "SIMPLES_NACIONAL";
  officialPayload: Record<string, unknown>;
  officialResponse: Record<string, unknown> | null;
  memoriaCalculo?: Record<string, string> | null;
  itemErrors?: Array<{ code?: string; title?: string; detail?: string }>;
  breakdown: {
    baseCalculoCents: string;
    cbsCents: string;
    ibsEstadualCents: string;
    ibsMunicipalCents: string;
    impostoSeletivoCents: string;
    totalTaxCents: string;
    netAfterTaxCents: string;
    effectiveRateBps: number;
  };
}

interface AccountItem {
  id: string;
  name: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

const BRAZIL_UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

export default function TributosPage() {
  const { toast } = useToast();

  const [status, setStatus] = useState<ReceitaStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);

  // Accounts & Categories for "Lancar em Contas a Pagar"
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  // Calculation Form
  const [regime, setRegime] = useState<"REGIME_REGULAR" | "SIMPLES_NACIONAL">("REGIME_REGULAR");
  const [mode, setMode] = useState<"AUTO" | "OFFICIAL_API" | "MANUAL_RATES">("AUTO");
  const [uf, setUf] = useState("CE");
  const [municipioIbge, setMunicipioIbge] = useState("2304400");
  const [fatoGeradorDate, setFatoGeradorDate] = useState("2027-01-10");
  const [ncm, setNcm] = useState("10063021");
  const [nbs, setNbs] = useState("");
  const [cst, setCst] = useState("200");
  const [cClassTrib, setCClassTrib] = useState("200003");
  const [baseCalculo, setBaseCalculo] = useState("1.000,00");
  const [quantidade, setQuantidade] = useState("1");
  const [unidade, setUnidade] = useState("UN");
  const [rateCbs, setRateCbs] = useState("8,80");
  const [rateIbsEst, setRateIbsEst] = useState("0,05");
  const [rateIbsMun, setRateIbsMun] = useState("0,05");
  const [rateIs, setRateIs] = useState("0,00");

  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState("");
  const [result, setResult] = useState<TaxCalculationResponse | null>(null);

  // Open Data Query
  const [openDataResource, setOpenDataResource] = useState("aliquota-uniao");
  const [openDataParam, setOpenDataParam] = useState("");
  const [openDataResult, setOpenDataResult] = useState<unknown>(null);
  const [loadingOpenData, setLoadingOpenData] = useState(false);

  // Modal Lancar em Contas a Pagar
  const [payableOpen, setPayableOpen] = useState(false);
  const [payableDesc, setPayableDesc] = useState("");
  const [payableDueDate, setPayableDueDate] = useState(() => toIsoDateInput());
  const [payableAccountId, setPayableAccountId] = useState("");
  const [payableCategoryId, setPayableCategoryId] = useState("");
  const [savingPayable, setSavingPayable] = useState(false);

  const fetchInitial = useCallback(async () => {
    const [statusRes, accRes, catRes] = await Promise.all([
      apiFetch<{ status: ReceitaStatus }>("/api/v1/tax/status"),
      apiFetch<{ accounts: AccountItem[] }>("/api/v1/accounts"),
      apiFetch<{ categories: CategoryItem[] }>("/api/v1/categories?type=EXPENSE"),
    ]);
    return { status: statusRes.status, accounts: accRes.accounts, categories: catRes.categories };
  }, []);

  useEffect(() => {
    let active = true;
    fetchInitial()
      .then((res) => {
        if (!active) return;
        setStatus(res.status);
        setAccounts(res.accounts);
        setCategories(res.categories);
        if (res.accounts[0]) setPayableAccountId(res.accounts[0].id);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, [fetchInitial]);

  async function refreshStatus() {
    setCheckingStatus(true);
    try {
      const res = await apiFetch<{ status: ReceitaStatus }>("/api/v1/tax/status");
      setStatus(res.status);
    } finally {
      setCheckingStatus(false);
    }
  }

  function parseDecimalPercent(raw: string): number | undefined {
    const cleaned = raw.trim().replace(",", ".");
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  }

  async function handleCalculate(e: React.FormEvent) {
    e.preventDefault();
    setCalcError("");
    setCalculating(true);
    try {
      const res = await apiFetch<TaxCalculationResponse>("/api/v1/tax/calculate", {
        method: "POST",
        body: JSON.stringify({
          regime,
          mode,
          uf,
          municipioIbge: Number(municipioIbge),
          dhFatoGerador: `${fatoGeradorDate}T10:00:00-03:00`,
          ncm: ncm.trim() || null,
          nbs: nbs.trim() || null,
          cst,
          cClassTrib,
          baseCalculoCents: baseCalculo,
          quantidade: Number(quantidade.replace(",", ".")) || 1,
          unidade,
          aliquotasNominais: {
            cbs: parseDecimalPercent(rateCbs),
            ibsEstadual: parseDecimalPercent(rateIbsEst),
            ibsMunicipal: parseDecimalPercent(rateIbsMun),
            impostoSeletivo: parseDecimalPercent(rateIs),
          },
        }),
      });
      setResult(res);
      toast({
        type: "success",
        title:
          res.source === "RECEITA_FEDERAL_API"
            ? "Apurado via API oficial da Receita!"
            : "Simulacao calculada com precisao em centavos!",
      });
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : "Erro ao calcular tributos.");
    } finally {
      setCalculating(false);
    }
  }

  async function handleFetchOpenData() {
    setLoadingOpenData(true);
    setOpenDataResult(null);
    try {
      const qs = new URLSearchParams({ resource: openDataResource });
      if (openDataParam.trim()) {
        if (openDataResource === "aliquota-uf") qs.set("uf", openDataParam.trim().toUpperCase());
        else if (openDataResource === "aliquota-municipio") qs.set("codigo", openDataParam.trim());
        else if (openDataResource === "simples-atividades") qs.set("data", openDataParam.trim());
        else qs.set("codigo", openDataParam.trim());
      }
      const res = await apiFetch<{ data: unknown }>(`/api/v1/tax/open-data?${qs.toString()}`);
      setOpenDataResult(res.data);
    } catch (err) {
      toast({
        type: "error",
        title: "Dados abertos indisponiveis",
        description: err instanceof Error ? err.message : "Conecte a API da Receita Federal.",
      });
    } finally {
      setLoadingOpenData(false);
    }
  }

  async function handleCreatePayable(e: React.FormEvent) {
    e.preventDefault();
    if (!result) return;
    setSavingPayable(true);
    try {
      await apiFetch("/api/v1/transactions", {
        method: "POST",
        body: JSON.stringify({
          accountId: payableAccountId,
          categoryId: payableCategoryId || null,
          description: payableDesc,
          amountCents: result.breakdown.totalTaxCents,
          type: "EXPENSE",
          status: "PENDING",
          paymentMethod: "BOLETO",
          occurredAt: `${payableDueDate}T12:00:00.000Z`,
          dueDate: `${payableDueDate}T12:00:00.000Z`,
          isRecurring: false,
          installmentsCount: 1,
          notes: `Apuracao RTC (${result.regime}) - CBS ${formatBRL(
            result.breakdown.cbsCents
          )} | IBS ${formatBRL(
            BigInt(result.breakdown.ibsEstadualCents) + BigInt(result.breakdown.ibsMunicipalCents)
          )} | IS ${formatBRL(result.breakdown.impostoSeletivoCents)}`,
        }),
      });
      toast({
        type: "success",
        title: "Tributo lancado em Contas a Pagar!",
        description: "O compromisso ja aparece no seu dashboard e alertas.",
      });
      setPayableOpen(false);
    } catch (err) {
      toast({
        type: "error",
        title: "Erro ao lancar tributo",
        description: err instanceof Error ? err.message : "Verifique os campos.",
      });
    } finally {
      setSavingPayable(false);
    }
  }

  const anyOnline = Boolean(status?.regimeRegular.online || status?.simplesNacional.online);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Calculadora Tributaria (Receita Federal — RTC)"
        description="Simule CBS, IBS e Imposto Seletivo (LC 214/2025) integrando com a API oficial da Receita Federal e lance em Contas a Pagar."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setSetupOpen(true)}>
              <Terminal className="h-4 w-4" />
              Como ativar API oficial
            </Button>
            <Button variant="secondary" size="sm" loading={checkingStatus} onClick={refreshStatus}>
              <RefreshCw className="h-4 w-4" />
              Testar conexao
            </Button>
          </>
        }
      />

      {/* Status da Integracao Receita Federal */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex items-center justify-between gap-3 py-3.5">
          <div>
            <p className="text-xs font-semibold">API Regime Regular (CBS / IBS / IS)</p>
            <p className="text-[11px] text-zinc-500">
              {status?.regimeRegular.url ?? "RECEITA_RTC_REGULAR_URL nao configurada"}
            </p>
          </div>
          <Badge tone={status?.regimeRegular.online ? "success" : "warning"}>
            {status?.regimeRegular.online ? (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Conectada
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
          </Badge>
        </Card>

        <Card className="flex items-center justify-between gap-3 py-3.5">
          <div>
            <p className="text-xs font-semibold">API Simples Nacional (CBS / IBS)</p>
            <p className="text-[11px] text-zinc-500">
              {status?.simplesNacional.url ?? "RECEITA_RTC_SIMPLES_URL nao configurada"}
            </p>
          </div>
          <Badge tone={status?.simplesNacional.online ? "success" : "warning"}>
            {status?.simplesNacional.online ? (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Conectada
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <WifiOff className="h-3 w-3" /> Offline
              </span>
            )}
          </Badge>
        </Card>
      </div>

      {!anyOnline && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            A API Java da Receita Federal nao esta conectada no momento. No modo{" "}
            <strong>Automatico</strong>, o sistema usa exclusivamente as{" "}
            <strong>aliquotas nominais informadas por voce</strong> (calculo em centavos sem inventar aliquotas). Clique em{" "}
            <strong>Como ativar API oficial</strong> para conectar o servico da Receita.
          </span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Formulario */}
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm font-semibold">Parametros da Operacao</h2>
          </div>

          <form onSubmit={handleCalculate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Regime Tributario">
                <select
                  value={regime}
                  onChange={(e) => setRegime(e.target.value as "REGIME_REGULAR" | "SIMPLES_NACIONAL")}
                  className={inputClassName}
                >
                  <option value="REGIME_REGULAR">Regime Regular</option>
                  <option value="SIMPLES_NACIONAL">Simples Nacional</option>
                </select>
              </Field>
              <Field label="Motor de Calculo">
                <select
                  value={mode}
                  onChange={(e) =>
                    setMode(e.target.value as "AUTO" | "OFFICIAL_API" | "MANUAL_RATES")
                  }
                  className={inputClassName}
                >
                  <option value="AUTO">Automatico (Receita + Fallback)</option>
                  <option value="OFFICIAL_API">Somente API Receita</option>
                  <option value="MANUAL_RATES">Aliquotas Informadas</option>
                </select>
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Base de calculo (R$)">
                <input
                  required
                  value={baseCalculo}
                  onChange={(e) => setBaseCalculo(e.target.value)}
                  className={inputClassName}
                />
              </Field>
              <Field label="Quantidade">
                <input
                  required
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  className={inputClassName}
                />
              </Field>
              <Field label="Unidade">
                <input
                  required
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value)}
                  className={inputClassName}
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="UF">
                <select
                  value={uf}
                  onChange={(e) => setUf(e.target.value)}
                  className={inputClassName}
                >
                  {BRAZIL_UFS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Cod. Municipio IBGE">
                <input
                  required
                  value={municipioIbge}
                  onChange={(e) => setMunicipioIbge(e.target.value)}
                  placeholder="2304400"
                  className={inputClassName}
                />
              </Field>
              <Field label="Data Fato Gerador">
                <input
                  type="date"
                  required
                  value={fatoGeradorDate}
                  onChange={(e) => setFatoGeradorDate(e.target.value)}
                  className={inputClassName}
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="NCM (Mercadoria)">
                <input
                  value={ncm}
                  onChange={(e) => setNcm(e.target.value)}
                  placeholder="10063021"
                  className={inputClassName}
                />
              </Field>
              <Field label="NBS (Servico, opcional)">
                <input
                  value={nbs}
                  onChange={(e) => setNbs(e.target.value)}
                  placeholder="Opcional"
                  className={inputClassName}
                />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="CST">
                <input
                  required
                  value={cst}
                  onChange={(e) => setCst(e.target.value)}
                  className={inputClassName}
                />
              </Field>
              <Field label="cClassTrib">
                <input
                  required
                  value={cClassTrib}
                  onChange={(e) => setCClassTrib(e.target.value)}
                  className={inputClassName}
                />
              </Field>
            </div>

            <div className="space-y-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
              <p className="text-xs font-semibold">Aliquotas Nominais (%)</p>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="CBS (%)">
                  <input
                    value={rateCbs}
                    onChange={(e) => setRateCbs(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
                <Field label="IBS Estadual (%)">
                  <input
                    value={rateIbsEst}
                    onChange={(e) => setRateIbsEst(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
                <Field label="IBS Municipal (%)">
                  <input
                    value={rateIbsMun}
                    onChange={(e) => setRateIbsMun(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
                <Field label="Imposto Seletivo (%)">
                  <input
                    value={rateIs}
                    onChange={(e) => setRateIs(e.target.value)}
                    className={inputClassName}
                  />
                </Field>
              </div>
            </div>

            {calcError && <ErrorBanner message={calcError} />}

            <Button type="submit" loading={calculating} className="w-full">
              <Calculator className="h-4 w-4" />
              Calcular tributos
            </Button>
          </form>
        </Card>

        {/* Resultados + Dados Abertos */}
        <div className="space-y-6 lg:col-span-3">
          {result ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Resultado da Apuracao</h2>
                  <p className="text-xs text-zinc-500">
                    Origem:{" "}
                    {result.source === "RECEITA_FEDERAL_API"
                      ? "API Oficial Receita Federal"
                      : "Calculo local em centavos pelas aliquotas informadas"}
                  </p>
                </div>
                <Button
                  size="sm"
                  disabled={BigInt(result.breakdown.totalTaxCents) <= 0n || accounts.length === 0}
                  onClick={() => {
                    setPayableDesc(
                      `Tributos RTC (${ncm || nbs || "Operacao"})`
                    );
                    setPayableOpen(true);
                  }}
                >
                  <CalendarPlus className="h-4 w-4" />
                  Lancar em Contas a Pagar
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950/60">
                  <p className="text-[11px] text-zinc-500">CBS (Uniao)</p>
                  <p className="tabular-money text-base font-semibold">
                    {formatBRL(result.breakdown.cbsCents)}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950/60">
                  <p className="text-[11px] text-zinc-500">IBS Estadual</p>
                  <p className="tabular-money text-base font-semibold">
                    {formatBRL(result.breakdown.ibsEstadualCents)}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950/60">
                  <p className="text-[11px] text-zinc-500">IBS Municipal</p>
                  <p className="tabular-money text-base font-semibold">
                    {formatBRL(result.breakdown.ibsMunicipalCents)}
                  </p>
                </div>
                <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-950/60">
                  <p className="text-[11px] text-zinc-500">Imposto Seletivo (IS)</p>
                  <p className="tabular-money text-base font-semibold">
                    {formatBRL(result.breakdown.impostoSeletivoCents)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    Total de Tributos ({formatBpsPercent(result.breakdown.effectiveRateBps)})
                  </p>
                  <p className="tabular-money text-base font-semibold text-amber-700 dark:text-amber-300">
                    {formatBRL(result.breakdown.totalTaxCents)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Liquido apos Tributos
                  </p>
                  <p className="tabular-money text-base font-semibold text-emerald-700 dark:text-emerald-300">
                    {formatBRL(result.breakdown.netAfterTaxCents)}
                  </p>
                </div>
              </div>

              <details className="rounded-xl border border-zinc-200 p-3 text-xs dark:border-zinc-800">
                <summary className="cursor-pointer font-semibold">
                  Auditoria JSON (Payload oficial Receita Federal)
                </summary>
                <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-zinc-950 p-3 text-[11px] text-zinc-100">
                  {JSON.stringify(
                    {
                      enviado: result.officialPayload,
                      ...(result.officialResponse ? { respostaReceita: result.officialResponse } : {}),
                    },
                    null,
                    2
                  )}
                </pre>
              </details>

              {result.itemErrors && result.itemErrors.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  <p className="font-semibold">Alertas/Inconsistencias retornadas pela Receita:</p>
                  {result.itemErrors.map((err, i) => (
                    <p key={i}>
                      <strong>{err.code ?? "Erro"}:</strong> {err.detail ?? err.title}
                    </p>
                  ))}
                </div>
              )}

              {result.memoriaCalculo && (
                <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                    Memoria de Calculo Oficial (Receita Federal)
                  </p>
                  {Object.entries(result.memoriaCalculo).map(([k, text]) => (
                    <p key={k} className="text-zinc-700 dark:text-zinc-300">
                      <strong className="uppercase">{k}:</strong> {text}
                    </p>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <Card className="flex flex-col items-center justify-center py-12 text-center">
              <Calculator className="mb-3 h-8 w-8 text-zinc-400" />
              <h3 className="text-sm font-semibold">Simulador pronto para calcular</h3>
              <p className="mt-1 max-w-md text-xs text-zinc-500">
                Preencha os dados fiscais ao lado e clique em Calcular tributos para visualizar o detalhamento de CBS, IBS e IS.
              </p>
            </Card>
          )}

          {/* Consulta Dados Abertos */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-sky-600" />
              <h2 className="text-sm font-semibold">Consulta Dados Abertos da Receita Federal</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={openDataResource}
                onChange={(e) => setOpenDataResource(e.target.value)}
                className={`${inputClassName} w-auto`}
              >
                <option value="aliquota-uniao">Aliquota Uniao (CBS)</option>
                <option value="aliquota-uf">Aliquota UF (IBS Estadual)</option>
                <option value="aliquota-municipio">Aliquota Municipio (IBS Municipal)</option>
                <option value="situacoes-tributarias">Situacoes Tributarias (CST)</option>
                <option value="ncm">Tabela NCM</option>
                <option value="nbs">Tabela NBS</option>
                <option value="simples-atividades">Atividades Simples Nacional</option>
              </select>
              <input
                value={openDataParam}
                onChange={(e) => setOpenDataParam(e.target.value)}
                placeholder="Filtro opcional (ex: CE, codigo, 2027-01-01)"
                className={`${inputClassName} min-w-[200px] flex-1`}
              />
              <Button
                variant="secondary"
                loading={loadingOpenData}
                onClick={handleFetchOpenData}
              >
                Consultar tabela
              </Button>
            </div>

            {openDataResult !== null && (
              <pre className="max-h-56 overflow-auto rounded-xl bg-zinc-950 p-3 text-[11px] text-zinc-100">
                {JSON.stringify(openDataResult, null, 2)}
              </pre>
            )}
          </Card>
        </div>
      </div>

      {/* Modal Como Conectar */}
      <Modal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        title="Como conectar a Calculadora Oficial da Receita Federal"
        description="A Receita Federal disponibiliza as APIs em Java (Spring Boot) sob licenca MIT no GitHub."
      >
        <div className="space-y-3 text-xs leading-relaxed">
          <p>
            <strong>1. Clone e execute o servico oficial (requer JDK 25 ou Docker):</strong>
          </p>
          <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-3 text-[11px] text-zinc-100">
{`git clone https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git
cd calculadora-rtc-regime-regular
./mvnw spring-boot:run`}
          </pre>
          <p>
            <strong>2. Configure no arquivo .env do Vertice Financas:</strong>
          </p>
          <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-3 text-[11px] text-zinc-100">
{`RECEITA_RTC_REGULAR_URL="http://localhost:8080/api/calculadora"
RECEITA_RTC_SIMPLES_URL="http://localhost:8081/calculadora"`}
          </pre>
          <p className="text-zinc-500">
            Reinicie o servidor Next.js e clique em <strong>Testar conexao</strong>. O Vertice passara a consultar as aliquotas oficiais e apurar os tributos diretamente pelo motor da Receita Federal.
          </p>
        </div>
      </Modal>

      {/* Modal Lancar em Contas a Pagar */}
      <Modal
        open={payableOpen}
        onClose={() => setPayableOpen(false)}
        title="Lancar tributo em Contas a Pagar"
        description={`Valor total apurado: ${formatBRL(result?.breakdown.totalTaxCents)}`}
      >
        <form onSubmit={handleCreatePayable} className="space-y-4">
          <Field label="Descricao do compromisso">
            <input
              required
              value={payableDesc}
              onChange={(e) => setPayableDesc(e.target.value)}
              className={inputClassName}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Conta prevista">
              <select
                required
                value={payableAccountId}
                onChange={(e) => setPayableAccountId(e.target.value)}
                className={inputClassName}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Vencimento">
              <input
                type="date"
                required
                value={payableDueDate}
                onChange={(e) => setPayableDueDate(e.target.value)}
                className={inputClassName}
              />
            </Field>
          </div>
          <Field label="Categoria">
            <select
              value={payableCategoryId}
              onChange={(e) => setPayableCategoryId(e.target.value)}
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPayableOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={savingPayable}>
              Confirmar lancamento
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
