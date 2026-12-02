"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  Landmark,
  CreditCard,
  PieChart,
  CalendarClock,
  CalendarCheck2,
  TrendingUp,
  Target,
  Scale,
  FileBarChart2,
  Sparkles,
  Calculator,
  Bell,
  Settings,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/primitives";
import { useTheme } from "@/components/theme-provider";
import { apiFetch } from "@/lib/api-client";

const NAV_GROUPS = [
  {
    label: "Visao Geral",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/movimentacoes", label: "Movimentacoes", icon: ArrowLeftRight },
      { href: "/contas", label: "Contas", icon: Landmark },
      { href: "/cartoes", label: "Cartoes", icon: CreditCard },
    ],
  },
  {
    label: "Compromissos",
    items: [
      { href: "/orcamento", label: "Orcamento", icon: PieChart },
      { href: "/pagar", label: "Contas a pagar", icon: CalendarClock },
      { href: "/receber", label: "Contas a receber", icon: CalendarCheck2 },
    ],
  },
  {
    label: "Patrimonio",
    items: [
      { href: "/investimentos", label: "Investimentos", icon: TrendingUp },
      { href: "/metas", label: "Metas", icon: Target },
      { href: "/dividas", label: "Dividas", icon: Scale },
    ],
  },
  {
    label: "Analise e Sistema",
    items: [
      { href: "/relatorios", label: "Relatorios", icon: FileBarChart2 },
      { href: "/inteligencia", label: "Inteligencia", icon: Sparkles },
      { href: "/tributos", label: "Calculadora RTC", icon: Calculator },
      { href: "/notificacoes", label: "Notificacoes", icon: Bell },
      { href: "/configuracoes", label: "Configuracoes", icon: Settings },
    ],
  },
];

export function AppShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let active = true;
    apiFetch<{ notifications: Array<{ isRead: boolean }> }>("/api/v1/notifications")
      .then((res) => {
        if (active) {
          setUnreadCount(res.notifications.filter((n) => !n.isRead).length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            {group.label}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onSelect}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-zinc-950 text-white dark:bg-emerald-500/15 dark:text-emerald-400"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.href === "/notificacoes" && unreadCount > 0 && (
                    <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-900/60 lg:flex">
        <div className="flex h-16 items-center border-b border-zinc-200/80 px-5 dark:border-zinc-800/80">
          <BrandLogo />
        </div>
        {renderNav()}
        <div className="border-t border-zinc-200/80 p-3 dark:border-zinc-800/80">
          <div className="flex items-center justify-between rounded-xl bg-zinc-50 p-2.5 dark:bg-zinc-900">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {user.name}
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-red-600 dark:hover:bg-zinc-800"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white dark:bg-zinc-900">
            <div className="flex h-16 items-center justify-between border-b border-zinc-200 px-5 dark:border-zinc-800">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Area Principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-zinc-200/80 bg-white/80 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/80 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800 lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="lg:hidden">
              <BrandLogo compact />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/movimentacoes"
              className="hidden rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 sm:inline-flex"
            >
              + Nova movimentacao
            </Link>
            <Link
              href="/notificacoes"
              className="relative rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Notificacoes"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
              )}
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Alternar tema"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}