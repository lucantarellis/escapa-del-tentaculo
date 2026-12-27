import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { PlanId } from "@/lib/plans";
import { db, schema } from "@/server/db";
import { adminEmails, env } from "@/server/env";
import { mailConfigured, sendMail } from "@/server/mail";

function build() {
  const e = env();
  return betterAuth({
    appName: "VIRAL LAB",
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(e.APP_URL).origin],
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      ...(mailConfigured() && {
        sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
          await sendMail(user.email, "Restablecer tu contraseña de VIRAL LAB", `Abrí este enlace para elegir una contraseña nueva:\n\n${url}\n\nSi no lo pediste, ignorá este mensaje.`);
        },
      }),
    },
    user: {
      additionalFields: {
        // `input: false`: nadie puede asignarse rol ni plan desde el registro.
        role: { type: "string", required: false, defaultValue: "user", input: false },
        plan: { type: "string", required: false, defaultValue: "free", input: false },
      },
      deleteUser: { enabled: false },
    },
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              role: adminEmails().includes(user.email.toLowerCase()) ? "admin" : "user",
              plan: env().DEFAULT_PLAN,
            },
          }),
        },
      },
    },
    telemetry: { enabled: false },
  });
}

let instance: ReturnType<typeof build> | null = null;
export function auth() {
  return (instance ??= build());
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  plan: PlanId;
}

export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { role?: string | null; plan?: string | null };
  return { id: u.id, name: u.name, email: u.email, role: u.role === "admin" ? "admin" : "user", plan: (u.plan ?? "free") as PlanId };
});

/** Para páginas: redirige al ingreso si no hay sesión. */
export async function requireUser(): Promise<CurrentUser> {
  return (await currentUser()) ?? redirect("/login");
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
