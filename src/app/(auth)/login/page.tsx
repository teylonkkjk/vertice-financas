"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { BrandLogo, Button, Field, inputClassName } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      toast({ type: "success", title: "Bem-vindo de volta!" });
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-zinc-950 p-10 text-zinc-50 lg:flex">
        <BrandLogo />
        <div className="max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Precisao financeira em centavos
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Clareza absoluta sobre seu patrimonio, contas e metas.
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Controle receitas, despesas parceladas, faturas de cartao sem dupla contagem,
            investimentos e simulacoes de quitacao em um unico lugar.
          </p>
        </div>
        <p className="text-xs text-zinc-500">
          Vertice Financas • Seus dados protegidos e isolados.
        </p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <BrandLogo />
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Entrar na conta</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Acesse seu painel financeiro pessoal.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="E-mail">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className={inputClassName}
              />
            </Field>
            <Field label="Senha">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={inputClassName}
              />
            </Field>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                Esqueceu a senha?
              </Link>
            </div>

            <Button type="submit" loading={loading} className="w-full" size="lg">
              Entrar
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <p className="text-center text-sm text-zinc-500 dark:text-zinc-400">
            Ainda nao tem conta?{" "}
            <Link
              href="/register"
              className="font-medium text-zinc-950 underline-offset-4 hover:underline dark:text-emerald-400"
            >
              Criar conta gratis
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}