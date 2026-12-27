"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Field, Input } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";

/** Mensajes de Better Auth traducidos. Lo que no está acá se muestra como fallo genérico. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "El correo o la contraseña no coinciden.",
  USER_ALREADY_EXISTS: "Ya hay una cuenta con ese correo. Probá ingresar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ya hay una cuenta con ese correo. Probá ingresar.",
  PASSWORD_TOO_SHORT: "La contraseña necesita al menos 10 caracteres.",
  INVALID_EMAIL: "Revisá el correo: no parece válido.",
  INVALID_TOKEN: "El enlace venció o ya se usó. Pedí uno nuevo.",
};
type Result = { error?: { code?: string; status?: number } | null };
const explain = (e: NonNullable<Result["error"]>) => (e.status === 429 ? "Demasiados intentos seguidos. Esperá un minuto." : MESSAGES[e.code ?? ""] ?? "No pudimos completar la acción. Probá de nuevo.");

function useSubmit(action: (data: Record<string, string>) => Promise<Result>, onDone: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    const res = await action(data).catch((): Result => ({ error: {} }));
    if (res.error) {
      setError(explain(res.error));
      setBusy(false);
    } else onDone();
  };
  return { error, busy, onSubmit };
}

function AuthShell({ title, lead, children, footer }: { title: string; lead: string; children: ReactNode; footer: ReactNode }) {
  return <><h1 className="text-[28px] font-semibold">{title}</h1><p className="mt-2 mb-8 text-muted">{lead}</p>{children}<p className="mt-6 text-sm text-muted">{footer}</p></>;
}
const linkClass = "text-accent-ink underline-offset-4 hover:underline";
const enter = () => window.location.assign("/dashboard");

export function LoginForm({ canReset }: { canReset: boolean }) {
  const { error, busy, onSubmit } = useSubmit(({ email, password }) => authClient.signIn.email({ email, password }), enter);
  return (
    <AuthShell title="Ingresá a tu laboratorio" lead="Tus videos y análisis te están esperando." footer={<>Primera vez acá? <Link href="/signup" className={linkClass}>Creá una cuenta</Link></>}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Correo">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required autoFocus />}</Field>
        <Field label="Contraseña">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
        {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
        <Button type="submit" size="lg" loading={busy}>Ingresar</Button>
        {canReset && <Link href="/forgot" className={`${linkClass} text-sm`}>Olvidé mi contraseña</Link>}
      </form>
    </AuthShell>
  );
}

export function SignupForm() {
  const { error, busy, onSubmit } = useSubmit(({ name, email, password }) => authClient.signUp.email({ name, email, password }), enter);
  return (
    <AuthShell title="Creá tu cuenta" lead="Tus videos son privados y no se usan para entrenar modelos." footer={<>Ya tenés cuenta? <Link href="/login" className={linkClass}>Ingresá</Link></>}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Nombre">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={80} autoFocus />}</Field>
        <Field label="Correo">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}</Field>
        <Field label="Contraseña" hint="Al menos 10 caracteres.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} />}</Field>
        {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
        <Button type="submit" size="lg" loading={busy}>Crear cuenta</Button>
      </form>
    </AuthShell>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  const { error, busy, onSubmit } = useSubmit(({ email }) => authClient.requestPasswordReset({ email, redirectTo: "/reset" }), () => setSent(true));
  return (
    <AuthShell title="Recuperá el acceso" lead="Te mandamos un enlace para elegir una contraseña nueva." footer={<Link href="/login" className={linkClass}>Volver a ingresar</Link>}>
      {sent ? <Notice tone="positive" title="Revisá tu correo">Si hay una cuenta con esa dirección, el enlace ya va en camino.</Notice> : (
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Correo">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required autoFocus />}</Field>
          {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
          <Button type="submit" size="lg" loading={busy}>Enviar enlace</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { error, busy, onSubmit } = useSubmit(({ password }) => authClient.resetPassword({ newPassword: password, token }), () => window.location.assign("/login"));
  return (
    <AuthShell title="Elegí una contraseña nueva" lead="Al guardarla se cierran las demás sesiones abiertas." footer={<Link href="/forgot" className={linkClass}>Pedir otro enlace</Link>}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <Field label="Contraseña nueva" hint="Al menos 10 caracteres.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} autoFocus />}</Field>
        {error && <Notice tone="danger"><span role="alert">{error}</span></Notice>}
        <Button type="submit" size="lg" loading={busy}>Guardar contraseña</Button>
      </form>
    </AuthShell>
  );
}
