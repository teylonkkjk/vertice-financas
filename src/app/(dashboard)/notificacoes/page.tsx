"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Trash2, BellRing } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingGrid,
  PageHeader,
} from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { formatDateTimeBR } from "@/lib/format";
import { NOTIFICATION_TYPE_LABELS } from "@/lib/constants";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificacoesPage() {
  const { toast } = useToast();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);

  const fetchAll = useCallback(async () => {
    const res = await apiFetch<{ notifications: NotificationItem[] }>("/api/v1/notifications");
    return res.notifications;
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then((res) => {
        if (active) {
          setItems(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Erro ao carregar notificacoes.");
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
      setItems(await fetchAll());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar notificacoes.");
    } finally {
      setLoading(false);
    }
  }

  async function markRead(id: string) {
    await apiFetch("/api/v1/notifications", {
      method: "PATCH",
      body: JSON.stringify({ id }),
    });
    await reload();
  }

  async function markAllRead() {
    await apiFetch("/api/v1/notifications", {
      method: "PATCH",
      body: JSON.stringify({ markAllRead: true }),
    });
    toast({ type: "success", title: "Todas as notificacoes marcadas como lidas." });
    await reload();
  }

  async function deleteOne(id: string) {
    await apiFetch("/api/v1/notifications", {
      method: "DELETE",
      body: JSON.stringify({ id }),
    });
    await reload();
  }

  async function clearRead() {
    await apiFetch("/api/v1/notifications", {
      method: "DELETE",
      body: JSON.stringify({ deleteAllRead: true }),
    });
    toast({ type: "success", title: "Notificacoes lidas removidas." });
    await reload();
  }

  async function runScan() {
    setScanning(true);
    try {
      const res = await apiFetch<{ createdCount: number }>("/api/v1/alerts/scan", {
        method: "POST",
      });
      toast({
        type: "info",
        title: "Varredura concluida",
        description: `${res.createdCount} alerta(s) gerado(s).`,
      });
      await reload();
    } finally {
      setScanning(false);
    }
  }

  const visible = filter === "UNREAD" ? items.filter((i) => !i.isRead) : items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Notificacoes"
        description="Alertas de vencimento, faturas, limites de orcamento, metas e seguranca."
        actions={
          <>
            <Button variant="secondary" size="sm" loading={scanning} onClick={runScan}>
              <BellRing className="h-4 w-4" />
              Verificar alertas
            </Button>
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" />
              Marcar todas lidas
            </Button>
            <Button variant="ghost" size="sm" onClick={clearRead}>
              <Trash2 className="h-4 w-4" />
              Limpar lidas
            </Button>
          </>
        }
      />

      <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setFilter("ALL")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            filter === "ALL"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Todas ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter("UNREAD")}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
            filter === "UNREAD"
              ? "bg-zinc-950 text-white dark:bg-emerald-500 dark:text-zinc-950"
              : "text-zinc-500"
          }`}
        >
          Nao lidas ({items.filter((i) => !i.isRead).length})
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={reload} />}

      {loading ? (
        <LoadingGrid count={3} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="Nenhuma notificacao"
          description="Tudo em dia! Seus alertas financeiros aparecerão aqui."
        />
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <Card
              key={item.id}
              className={`flex flex-col justify-between gap-3 sm:flex-row sm:items-center ${
                !item.isRead ? "border-emerald-500/40" : "opacity-80"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={!item.isRead ? "info" : "neutral"}>
                    {NOTIFICATION_TYPE_LABELS[item.type] ?? item.type}
                  </Badge>
                  <h3 className="text-sm font-semibold">{item.title}</h3>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">{item.message}</p>
                <p className="text-[11px] text-zinc-400">{formatDateTimeBR(item.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                {!item.isRead && (
                  <Button size="sm" variant="secondary" onClick={() => markRead(item.id)}>
                    Marcar lida
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => deleteOne(item.id)}
                  className="rounded-lg p-1.5 text-zinc-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
