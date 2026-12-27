import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { log } from "@/server/log";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db().execute(sql`select 1`);
    return NextResponse.json({ ok: true });
  } catch (error) {
    log("error", "health.database", { error });
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
