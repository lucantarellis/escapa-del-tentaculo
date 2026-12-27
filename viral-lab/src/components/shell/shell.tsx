"use client";

import { LogOut, Menu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Dialog as RDialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/ui/overlay";
import { authClient } from "@/lib/auth-client";
import type { Notification } from "./notifications";
import { cn, initials, number } from "@/lib/utils";
import { Logo } from "./logo";
import { ADMIN_ITEM, ANALYZE, NAV, isActive, type NavItem } from "./nav";
import { Notifications } from "./notifications";
import { ThemeToggle } from "./theme";

export interface ShellProps {
  user: { name: string; email: string; role: "user" | "admin" };
  usage: { planName: string; used: number; limit: number };
  notifications: { items: Notification[]; unread: number };
  children: ReactNode;
}

export function Shell({ user, usage, notifications, children }: ShellProps) {
  const path = usePathname();
  const groups = user.role === "admin" ? NAV.map((g, i) => (i === NAV.length - 1 ? { ...g, items: [...g.items, ADMIN_ITEM] } : g)) : NAV;
  return (
    <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-pop">Ir al contenido</a>
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r px-4 pt-6 pb-4 lg:flex">
        <Link href="/dashboard" className="mx-2 mb-7 self-start rounded-md"><Logo tagline /></Link>
        <Button asChild className="mb-6 justify-start"><Link href={ANALYZE.href}><Plus />Analizar nuevo video</Link></Button>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-6 overflow-y-auto">
          {groups.map((g) => (
            <div key={g.title}>
              <p className="mb-1.5 px-3 text-xs text-faint">{g.title}</p>
              {g.items.map((item) => <SideLink key={item.href} item={item} active={isActive(item, path)} />)}
            </div>
          ))}
        </nav>
        <Usage {...usage} />
        <div className="mt-3 flex items-center gap-1 border-t pt-3">
          <Account user={user} />
          <Notifications initial={notifications} />
        </div>
      </aside>

      <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-page/85 px-4 backdrop-blur lg:hidden">
        <Link href="/dashboard" className="rounded-md"><Logo /></Link>
        <Notifications initial={notifications} />
      </header>

      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-[1180px] min-w-0 px-4 pt-6 pb-28 outline-none sm:px-8 lg:pt-10 lg:pb-16">{children}</main>
      <MobileBar path={path} groups={groups} user={user} usage={usage} />
    </div>
  );
}

function SideLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  return (
    <Link href={item.href} onClick={onClick} aria-current={active ? "page" : undefined}
      className={cn("flex h-9 items-center gap-3 rounded-[9px] px-3 text-sm transition-colors", active ? "bg-surface font-medium text-ink shadow-card dark:bg-line" : "text-muted hover:bg-surface/70 hover:text-ink dark:hover:bg-line/50")}>
      <item.icon className={cn("size-4", active ? "text-accent-ink" : "text-faint")} aria-hidden />{item.label}
    </Link>
  );
}

function Usage({ planName, used, limit }: ShellProps["usage"]) {
  const ratio = Math.min(1, used / limit);
  return (
    <Link href="/settings#plan" className="block rounded-xl px-3 py-2 text-[13px] hover:bg-surface/70 dark:hover:bg-line/50">
      <span className="flex justify-between"><span className="text-muted">Plan {planName}</span><span className="tabular-nums">{number(limit - used)} <span className="text-faint">créditos</span></span></span>
      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line-strong"><span className={cn("block h-full rounded-full", ratio > 0.9 ? "bg-danger" : "bg-accent")} style={{ width: `${ratio * 100}%` }} /></span>
    </Link>
  );
}

async function signOut() {
  await authClient.signOut();
  window.location.assign("/login");
}

function Account({ user }: { user: ShellProps["user"] }) {
  return (
    <Popover align="start" className="w-64 p-2" trigger={
      <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-surface/70 dark:hover:bg-line/50">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-ink">{initials(user.name)}</span>
        <span className="truncate">{user.name}</span>
      </button>
    }>
      <p className="truncate px-3 pt-1 pb-2 text-[13px] text-faint">{user.email}</p>
      <ThemeToggle />
      <button type="button" onClick={signOut} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-sunken dark:hover:bg-line"><LogOut className="size-4 text-faint" />Cerrar sesión</button>
    </Popover>
  );
}

function MobileBar({ path, groups, user, usage }: { path: string; groups: { title: string; items: NavItem[] }[]; user: ShellProps["user"]; usage: ShellProps["usage"] }) {
  const [open, setOpen] = useState(false);
  const tabs = [NAV[0].items[0], NAV[0].items[1], ANALYZE, NAV[1].items[0]];
  return (
    <nav aria-label="Principal" className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      {tabs.map((item) => {
        const active = isActive(item, path);
        const primary = item === ANALYZE;
        return (
          <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px]", active ? "font-medium text-accent-ink" : "text-muted")}>
            <span className={cn("grid place-items-center", primary && "size-8 rounded-[10px] bg-accent text-white")}><item.icon className={primary ? "size-[18px]" : "size-5"} aria-hidden /></span>
            {item.short ?? item.label}
          </Link>
        );
      })}
      <RDialog.Root open={open} onOpenChange={setOpen}>
        <RDialog.Trigger className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] text-muted"><Menu className="size-5" aria-hidden />Más</RDialog.Trigger>
        <RDialog.Portal>
          <RDialog.Overlay className="fixed inset-0 z-50 bg-[#191923]/40" />
          <RDialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t bg-page p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <RDialog.Title className="mb-3 px-3 text-base font-semibold">{user.name}</RDialog.Title>
            <Usage {...usage} />
            <div className="mt-3 grid gap-4">
              {groups.map((g) => (
                <div key={g.title}>
                  <p className="mb-1 px-3 text-xs text-faint">{g.title}</p>
                  {g.items.map((item) => <SideLink key={item.href} item={item} active={isActive(item, path)} onClick={() => setOpen(false)} />)}
                </div>
              ))}
              <div className="border-t pt-3"><ThemeToggle />
                <button type="button" onClick={signOut} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm"><LogOut className="size-4 text-faint" />Cerrar sesión</button>
              </div>
            </div>
          </RDialog.Content>
        </RDialog.Portal>
      </RDialog.Root>
    </nav>
  );
}
