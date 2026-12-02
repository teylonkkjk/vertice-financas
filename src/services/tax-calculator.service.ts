import crypto from "node:crypto";
import { AppError } from "@/lib/http";
import {
  calculateTaxesFromRatesCents,
  percentToBps,
  type TaxCalculationBreakdown,
} from "@/domain/finance/tax";

export type TaxRegime = "REGIME_REGULAR" | "SIMPLES_NACIONAL";
export type TaxCalculationMode = "AUTO" | "OFFICIAL_API" | "MANUAL_RATES";

export interface TaxCalculationInput {
  regime: TaxRegime;
  mode: TaxCalculationMode;
  uf: string;
  municipioIbge: number;
  dhFatoGerador?: string;
  ncm?: string | null;
  nbs?: string | null;
  cst: string;
  cClassTrib: string;
  baseCalculoCents: bigint;
  quantidade: number;
  unidade: string;
  aliquotasNominais?: {
    cbs?: number;
    ibsEstadual?: number;
    ibsMunicipal?: number;
    impostoSeletivo?: number;
  };
}

export interface ReceitaIntegrationStatus {
  regimeRegular: {
    configured: boolean;
    url: string | null;
    online: boolean;
    details: string;
  };
  simplesNacional: {
    configured: boolean;
    url: string | null;
    online: boolean;
    details: string;
  };
}

function getReceitaUrls() {
  const regularUrl = process.env.RECEITA_RTC_REGULAR_URL?.trim() || null;
  const simplesUrl = process.env.RECEITA_RTC_SIMPLES_URL?.trim() || null;
  return { regularUrl, simplesUrl };
}

async function pingEndpoint(url: string): Promise<{ online: boolean; details: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (res.ok) {
      return { online: true, details: `Conectado (${res.status})` };
    }
    return { online: false, details: `Respondeu HTTP ${res.status}` };
  } catch (err) {
    return {
      online: false,
      details: err instanceof Error ? err.message : "Indisponivel",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function getReceitaIntegrationStatus(): Promise<ReceitaIntegrationStatus> {
  const { regularUrl, simplesUrl } = getReceitaUrls();
  const today = new Date().toISOString().slice(0, 10);

  const [regularPing, simplesPing] = await Promise.all([
    regularUrl
      ? pingEndpoint(`${regularUrl.replace(/\/$/, "")}/dados-abertos/aliquota-uniao?data=${today}`)
      : Promise.resolve({ online: false, details: "Variavel RECEITA_RTC_REGULAR_URL nao configurada." }),
    simplesUrl
      ? pingEndpoint(`${simplesUrl.replace(/\/$/, "")}/versao`)
      : Promise.resolve({ online: false, details: "Variavel RECEITA_RTC_SIMPLES_URL nao configurada." }),
  ]);

  return {
    regimeRegular: {
      configured: Boolean(regularUrl),
      url: regularUrl,
      online: regularPing.online,
      details: regularPing.details,
    },
    simplesNacional: {
      configured: Boolean(simplesUrl),
      url: simplesUrl,
      online: simplesPing.online,
      details: simplesPing.details,
    },
  };
}

export function buildOfficialReceitaPayload(input: TaxCalculationInput) {
  const baseFloat = Number(input.baseCalculoCents) / 100;
  const dhFatoGerador = input.dhFatoGerador ?? new Date().toISOString();
  const year = Number(dhFatoGerador.slice(0, 4)) || new Date().getUTCFullYear();

  const hasNominalRates =
    input.aliquotasNominais &&
    (input.aliquotasNominais.cbs !== undefined ||
      input.aliquotasNominais.ibsEstadual !== undefined ||
      input.aliquotasNominais.ibsMunicipal !== undefined ||
      input.aliquotasNominais.impostoSeletivo !== undefined);

  const itemPayload: Record<string, unknown> = {
    numero: 1,
    ...(input.ncm ? { ncm: input.ncm } : {}),
    ...(input.nbs ? { nbs: input.nbs } : {}),
    cst: input.cst,
    cClassTrib: input.cClassTrib,
    baseCalculo: baseFloat,
    quantidade: input.quantidade,
    unidade: input.unidade,
  };

  // Regra oficial Receita Federal: aliquotasNominais e obrigatorio a partir de 2027 e proibido antes de 2027
  if (year >= 2027 && hasNominalRates && input.aliquotasNominais) {
    itemPayload.aliquotasNominais = {
      ...(input.aliquotasNominais.cbs !== undefined ? { cbs: input.aliquotasNominais.cbs } : {}),
      ...(input.aliquotasNominais.ibsEstadual !== undefined
        ? { ibsEstadual: input.aliquotasNominais.ibsEstadual }
        : {}),
      ...(input.aliquotasNominais.ibsMunicipal !== undefined
        ? { ibsMunicipal: input.aliquotasNominais.ibsMunicipal }
        : {}),
      ...(input.aliquotasNominais.impostoSeletivo !== undefined &&
      input.aliquotasNominais.impostoSeletivo > 0
        ? { impostoSeletivo: { adValorem: input.aliquotasNominais.impostoSeletivo } }
        : {}),
    };
  }

  return {
    id: crypto.randomUUID().replace(/-/g, ""),
    versao: "1.0.0",
    dhFatoGerador,
    municipio: input.municipioIbge,
    uf: input.uf,
    itens: [itemPayload],
  };
}

function toCentsFromApiAmount(val: unknown): bigint {
  if (typeof val === "number" && Number.isFinite(val)) {
    return BigInt(Math.round(val * 100));
  }
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val.replace(",", "."));
    if (Number.isFinite(parsed)) return BigInt(Math.round(parsed * 100));
  }
  return 0n;
}

/**
 * Extrai valores de CBS, IBS Estadual/Municipal e Imposto Seletivo
 * da resposta oficial da Calculadora RTC da Receita Federal.
 */
export function parseOfficialReceitaResponse(
  baseCalculoCents: bigint,
  raw: Record<string, unknown>
): TaxCalculationBreakdown {
  const objetos = Array.isArray(raw.objetos)
    ? (raw.objetos as Array<Record<string, unknown>>)
    : Array.isArray(raw.itens)
      ? (raw.itens as Array<Record<string, unknown>>)
      : [];

  const first = objetos[0] ?? raw;
  const tribCalc = (first.tribCalc as Record<string, unknown> | undefined) ?? undefined;

  // Estrutura oficial Receita Federal: objetos[0].tribCalc.IBSCBS.gIBSCBS
  const ibscbs = (tribCalc?.IBSCBS as Record<string, unknown> | undefined) ?? undefined;
  const gIBSCBS = (ibscbs?.gIBSCBS as Record<string, unknown> | undefined) ?? undefined;

  if (gIBSCBS || tribCalc?.IS) {
    const gCBS = gIBSCBS?.gCBS as Record<string, unknown> | undefined;
    const gIBSUF = gIBSCBS?.gIBSUF as Record<string, unknown> | undefined;
    const gIBSMun = gIBSCBS?.gIBSMun as Record<string, unknown> | undefined;
    const isNode = tribCalc?.IS as Record<string, unknown> | undefined;

    const cbsCents = toCentsFromApiAmount(gCBS?.vCBS ?? 0);
    const ibsEstadualCents = toCentsFromApiAmount(gIBSUF?.vIBSUF ?? 0);
    const ibsMunicipalCents = toCentsFromApiAmount(gIBSMun?.vIBSMun ?? 0);
    const impostoSeletivoCents = toCentsFromApiAmount(isNode?.vIS ?? 0);
    const totalTaxCents =
      cbsCents + ibsEstadualCents + ibsMunicipalCents + impostoSeletivoCents;
    const netAfterTaxCents =
      baseCalculoCents > totalTaxCents ? baseCalculoCents - totalTaxCents : 0n;
    const effectiveRateBps =
      baseCalculoCents > 0n
        ? Number((totalTaxCents * 10_000n) / baseCalculoCents)
        : 0;

    return {
      baseCalculoCents,
      cbsCents,
      ibsEstadualCents,
      ibsMunicipalCents,
      impostoSeletivoCents,
      totalTaxCents,
      netAfterTaxCents,
      effectiveRateBps,
    };
  }

  // Fallback para formato simplificado ou totalizador
  const tributos = (first.tributos as Record<string, unknown> | undefined) ?? first;
  const cbsNode = (tributos.CBS ?? tributos.cbs) as Record<string, unknown> | number | undefined;
  const ibsEstNode = (tributos.IBSUF ?? tributos.ibsEstadual ?? tributos.IBSEstadual) as
    | Record<string, unknown>
    | number
    | undefined;
  const ibsMunNode = (tributos.IBSMun ?? tributos.ibsMunicipal ?? tributos.IBSMunicipal) as
    | Record<string, unknown>
    | number
    | undefined;
  const isNode = (tributos.IS ?? tributos.impostoSeletivo) as
    | Record<string, unknown>
    | number
    | undefined;

  const extractVal = (node: Record<string, unknown> | number | undefined) => {
    if (node === undefined) return 0n;
    if (typeof node === "number") return toCentsFromApiAmount(node);
    return toCentsFromApiAmount(
      node.vTributo ?? node.valor ?? node.valorTributo ?? node.vCBS ?? node.vIBSUF ?? node.vIBSMun ?? node.vIS ?? 0
    );
  };

  const cbsCents = extractVal(cbsNode);
  const ibsEstadualCents = extractVal(ibsEstNode);
  const ibsMunicipalCents = extractVal(ibsMunNode);
  const impostoSeletivoCents = extractVal(isNode);
  const totalTaxCents =
    cbsCents + ibsEstadualCents + ibsMunicipalCents + impostoSeletivoCents;

  const netAfterTaxCents =
    baseCalculoCents > totalTaxCents ? baseCalculoCents - totalTaxCents : 0n;
  const effectiveRateBps =
    baseCalculoCents > 0n
      ? Number((totalTaxCents * 10_000n) / baseCalculoCents)
      : 0;

  return {
    baseCalculoCents,
    cbsCents,
    ibsEstadualCents,
    ibsMunicipalCents,
    impostoSeletivoCents,
    totalTaxCents,
    netAfterTaxCents,
    effectiveRateBps,
  };
}

export async function calculateTaxOperation(input: TaxCalculationInput) {
  const officialPayload = buildOfficialReceitaPayload(input);
  const { regularUrl, simplesUrl } = getReceitaUrls();
  const baseUrl = input.regime === "SIMPLES_NACIONAL" ? simplesUrl : regularUrl;

  if (input.mode !== "MANUAL_RATES" && baseUrl) {
    const endpoint =
      input.regime === "SIMPLES_NACIONAL"
        ? `${baseUrl.replace(/\/$/, "")}/observabilidade/simples-nacional`
        : `${baseUrl.replace(/\/$/, "")}/observabilidade/regime-geral`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(officialPayload),
        signal: controller.signal,
      });

      const rawResponse = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        if (input.mode === "OFFICIAL_API") {
          throw new AppError(
            `API da Receita retornou erro HTTP ${response.status}.`,
            502,
            "RECEITA_API_ERROR"
          );
        }
      } else {
        const breakdown = parseOfficialReceitaResponse(input.baseCalculoCents, rawResponse);
        const objetos = Array.isArray(rawResponse.objetos)
          ? (rawResponse.objetos as Array<Record<string, unknown>>)
          : [];
        const firstObj = objetos[0];
        const tribCalc = firstObj?.tribCalc as Record<string, unknown> | undefined;
        const ibscbs = tribCalc?.IBSCBS as Record<string, unknown> | undefined;
        const memoriaCalculo = (ibscbs?.memoriaCalculo as Record<string, string> | undefined) ?? null;
        const itemErrors = Array.isArray(firstObj?.erros)
          ? (firstObj.erros as Array<{ code?: string; title?: string; detail?: string }>)
          : [];

        return {
          source: "RECEITA_FEDERAL_API" as const,
          regime: input.regime,
          officialPayload,
          officialResponse: rawResponse,
          memoriaCalculo,
          itemErrors,
          breakdown,
        };
      }
    } catch (err) {
      if (input.mode === "OFFICIAL_API") {
        throw new AppError(
          `Nao foi possivel conectar a API oficial da Receita em ${endpoint}: ${
            err instanceof Error ? err.message : "Erro de rede"
          }`,
          503,
          "RECEITA_API_UNAVAILABLE"
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }

  if (input.mode === "OFFICIAL_API" && !baseUrl) {
    throw new AppError(
      "URL da API oficial da Receita Federal nao configurada (RECEITA_RTC_REGULAR_URL / RECEITA_RTC_SIMPLES_URL).",
      503,
      "RECEITA_API_NOT_CONFIGURED"
    );
  }

  const rates = input.aliquotasNominais;
  const hasAnyRate =
    rates &&
    (rates.cbs !== undefined ||
      rates.ibsEstadual !== undefined ||
      rates.ibsMunicipal !== undefined ||
      rates.impostoSeletivo !== undefined);

  if (!hasAnyRate) {
    throw new AppError(
      "API oficial da Receita desconectada. Para calcular localmente sem inventar aliquotas, informe ao menos uma aliquota nominal (CBS, IBS ou IS).",
      400,
      "MISSING_NOMINAL_RATES"
    );
  }

  const breakdown = calculateTaxesFromRatesCents(input.baseCalculoCents, {
    cbsBps: percentToBps(rates?.cbs ?? 0),
    ibsEstadualBps: percentToBps(rates?.ibsEstadual ?? 0),
    ibsMunicipalBps: percentToBps(rates?.ibsMunicipal ?? 0),
    impostoSeletivoBps: percentToBps(rates?.impostoSeletivo ?? 0),
  });

  return {
    source: "MANUAL_RATES_FALLBACK" as const,
    regime: input.regime,
    officialPayload,
    officialResponse: null,
    memoriaCalculo: null,
    itemErrors: [],
    breakdown,
  };
}

export async function fetchReceitaOpenData(
  resource:
    | "aliquota-uniao"
    | "aliquota-uf"
    | "aliquota-municipio"
    | "situacoes-tributarias"
    | "ncm"
    | "nbs"
    | "simples-atividades",
  query: Record<string, string>
) {
  const { regularUrl, simplesUrl } = getReceitaUrls();

  if (resource === "simples-atividades") {
    if (!simplesUrl) {
      throw new AppError(
        "RECEITA_RTC_SIMPLES_URL nao configurada para consultar atividades do Simples Nacional.",
        503,
        "RECEITA_API_NOT_CONFIGURED"
      );
    }
    const qs = new URLSearchParams(query);
    const res = await fetch(
      `${simplesUrl.replace(/\/$/, "")}/simples-nacional/atividades?${qs.toString()}`,
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new AppError(`Erro ao consultar Simples Nacional (HTTP ${res.status}).`, 502);
    }
    return res.json();
  }

  if (!regularUrl) {
    throw new AppError(
      "RECEITA_RTC_REGULAR_URL nao configurada para consultar dados abertos oficiais.",
      503,
      "RECEITA_API_NOT_CONFIGURED"
    );
  }

  const pathMap: Record<string, string> = {
    "aliquota-uniao": "/dados-abertos/aliquota-uniao",
    "aliquota-uf": "/dados-abertos/aliquota-uf",
    "aliquota-municipio": "/dados-abertos/aliquota-municipio",
    "situacoes-tributarias": "/dados-abertos/situacoes-tributarias/cbs-ibs",
    ncm: "/dados-abertos/ncm",
    nbs: "/dados-abertos/nbs",
  };

  const params = new URLSearchParams(query);
  if (!params.has("data")) {
    params.set("data", new Date().toISOString().slice(0, 10));
  }
  const url = `${regularUrl.replace(/\/$/, "")}${pathMap[resource]}?${params.toString()}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new AppError(`Erro ao consultar dados abertos da Receita (HTTP ${res.status}).`, 502);
  }
  return res.json();
}
