"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { CheckRow, Chips, Field, Input, Select, optionsOf } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { api, errorMessage } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { ALERT_KINDS, CONTENT_CATEGORIES, MARKETS, PLATFORMS, SINGLE_PLATFORMS, type AlertKind, type ContentCategory, type Market, type SinglePlatform } from "@/lib/domain";

export function MarketForm({ market }: { market: Market }) {
  const [value, setValue] = useState(market);
  const router = useRouter();
  const change = async (next: Market | "") => {
    if (!next || next === value) return;
    const before = value;
    setValue(next);
    try {
      await api("/profile", { method: "PATCH", body: { market: next } });
      toast.success(`Mercado: ${MARKETS[next].label}.`);
      router.refresh();
    } catch (e) {
      setValue(before);
      toast.error(errorMessage(e));
    }
  };
  return <Field label="Mercado" hint={`Las tendencias se filtran por este país y los textos se escriben en ${MARKETS[value].variant}.`} className="max-w-sm">{(p) => <Select {...p} value={value} onChange={change} options={optionsOf(MARKETS)} />}</Field>;
}

interface AlertValues { kinds: AlertKind[]; platforms: SinglePlatform[]; categories: ContentCategory[] }
export function AlertsForm({ initial, profileCategories }: { initial: AlertValues; profileCategories: ContentCategory[] }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api("/alerts", { method: "PUT", body: v });
      setSaved(v);
      toast.success("Alertas guardadas.");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="grid gap-6">
      <div className="grid gap-x-10 sm:grid-cols-2">
        {(Object.entries(ALERT_KINDS) as [AlertKind, string][]).map(([key, label]) => <CheckRow key={key} label={label} checked={v.kinds.includes(key)} onChange={(on) => setV({ ...v, kinds: on ? [...v.kinds, key] : v.kinds.filter((k) => k !== key) })} />)}
      </div>
      <div><p className="mb-2.5 text-[13px] font-medium">Plataformas</p><Chips multiple label="Plataformas" options={SINGLE_PLATFORMS.map((p) => ({ value: p, label: PLATFORMS[p].label }))} value={v.platforms} onChange={(platforms) => setV({ ...v, platforms })} /></div>
      <div><p className="text-[13px] font-medium">Categorías</p><p className="mb-2.5 text-[13px] text-faint">{v.categories.length ? "Solo recibís tendencias de estas categorías." : profileCategories.length ? `Sin elegir ninguna se usan las de tu perfil: ${profileCategories.map((c) => CONTENT_CATEGORIES[c]).join(", ")}.` : "Elegí al menos una para recibir alertas de tendencias. También podés definirlas en tu perfil creativo."}</p><Chips multiple label="Categorías" options={optionsOf(CONTENT_CATEGORIES)} value={v.categories} onChange={(categories) => setV({ ...v, categories })} /></div>
      <Button className="justify-self-start" loading={busy} disabled={JSON.stringify(v) === JSON.stringify(saved)} onClick={save}>Guardar alertas</Button>
    </div>
  );
}

const BAD_PASSWORD = "La contraseña actual no coincide.";
export function PasswordDialog() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Cambiar contraseña" description="Se cierran las sesiones abiertas en otros dispositivos." trigger={<Button variant="secondary">Cambiar contraseña</Button>}>
      {(close) => (
        <form className="grid gap-4" onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          setBusy(true);
          setError(null);
          const res = await authClient.changePassword({ currentPassword: String(data.get("current")), newPassword: String(data.get("next")), revokeOtherSessions: true });
          setBusy(false);
          if (res.error) return setError(res.error.code === "INVALID_PASSWORD" ? BAD_PASSWORD : "No pudimos cambiarla. Probá de nuevo.");
          toast.success("Contraseña actualizada.");
          close();
        }}>
          <Field label="Contraseña actual">{(p) => <Input {...p} name="current" type="password" autoComplete="current-password" required />}</Field>
          <Field label="Contraseña nueva" hint="Al menos 10 caracteres.">{(p) => <Input {...p} name="next" type="password" autoComplete="new-password" minLength={10} maxLength={128} required />}</Field>
          {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
          <Button type="submit" loading={busy} className="justify-self-end">Guardar</Button>
        </form>
      )}
    </Dialog>
  );
}

export function NameForm({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form className="flex max-w-sm items-end gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const next = String(new FormData(e.currentTarget).get("name")).trim();
      if (!next) return;
      setBusy(true);
      const res = await authClient.updateUser({ name: next });
      setBusy(false);
      if (res.error) return toast.error("No pudimos guardar el nombre.");
      toast.success("Nombre actualizado.");
      router.refresh();
    }}>
      <Field label="Nombre" className="flex-1">{(p) => <Input {...p} name="name" defaultValue={name} maxLength={80} required />}</Field>
      <Button type="submit" variant="secondary" loading={busy}>Guardar</Button>
    </form>
  );
}
