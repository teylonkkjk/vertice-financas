"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";
import { BrandLogo, Button, Field, inputClassName } from "@/components/ui/primitives";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <BrandLogo />
        {!submitted ? (
          <>
            <div>
              <h1 className="text-xl font-semibold">Recuperar senha</h1>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Informe o e-mail da sua conta. Para envio de e-mail transacional em producao, configure um provedor SMTP/Resend no servidor.
              </p>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="E-mail cadastrado">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className={inputClassName}
                />
              </Field>
              <Button type="submit" className="w-full" size="lg">
                Solicitar instrucoes
              </Button>
            </form>
          </>
        ) : (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <MailCheck className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold">Solicitacao registrada</h2>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Em ambiente local sem servidor SMTP configurado, voce pode redefinir a senha em{" "}
              <strong>Configuracoes &rarr; Seguranca</strong> apos o login ou via Prisma Studio.
            </p>
          </div>
        )}

        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o login
        </Link>
      </div>
    </div>
  );
}