import nodemailer from "nodemailer";
import { env } from "@/server/env";

export const mailConfigured = () => Boolean(env().SMTP_URL);

export async function sendMail(to: string, subject: string, text: string) {
  const { SMTP_URL, MAIL_FROM } = env();
  if (!SMTP_URL) throw new Error("SMTP_URL no está configurado");
  await nodemailer.createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, to, subject, text });
}
