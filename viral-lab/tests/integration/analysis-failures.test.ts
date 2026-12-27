import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { runAnalysis } from "@/server/analysis/pipeline";
import { closeDb, db, schema } from "@/server/db";
import { seedKnowledge } from "@/server/intelligence/seed";
import { stopBoss } from "@/server/queue";
import { analysisStatus, retryAnalysis } from "@/server/services/analyses";
import { usageSummary } from "@/server/services/usage";
import { deleteVideo } from "@/server/services/videos";
import { localPath } from "@/server/storage/local";
import { startAnthropicStub, type Stub } from "../helpers/anthropic-stub";
import { analyze, makeUser, setEnv, uploadFile } from "../helpers/factory";
import { makeFixtureVideo } from "../helpers/video";

let stub: Stub;
let video: string;

const withAI = () => setEnv({ AI_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "clave-de-prueba", ANTHROPIC_BASE_URL: stub.url });
const withoutAI = () => setEnv({ AI_PROVIDER: "none", ANTHROPIC_API_KEY: undefined });

beforeAll(async () => {
  stub = await startAnthropicStub();
  video = makeFixtureVideo();
  await seedKnowledge();
});
afterEach(() => {
  stub.handler = null;
  stub.calls.length = 0;
  withoutAI();
});
afterAll(async () => {
  await stopBoss();
  await stub.close();
  await closeDb();
});

const load = (id: string) => db().query.analyses.findFirst({ where: eq(schema.analyses.id, id), with: { categories: true, segments: { orderBy: (s, { asc }) => asc(s.idx) } } });

describe("fallos del proveedor", () => {
  it("reintenta fallos temporales y retoma sin medir de nuevo", async () => {
    withAI();
    const user = await makeUser();
    const id = await analyze(user, await uploadFile(user, video));
    stub.handler = (c) => (c.name === "evaluate" ? { __stop: "max_tokens" } : undefined);
    await expect(runAnalysis(id)).rejects.toThrow();
    expect((await load(id))!.status).toBe("queued");
    expect((await load(id))!.stages.find((s) => s.key === "evaluate")!.status).toBe("failed");
    stub.handler = null;
    stub.calls.length = 0;
    await runAnalysis(id);
    expect((await load(id))!.status).toBe("completed");
    // La comprensión ya estaba guardada: no se vuelve a pagar.
    expect(stub.calls.map((c) => c.name)).not.toContain("understand");
  });

  it("cierra con un mensaje claro cuando la credencial es inválida, devuelve créditos y permite reintentar", async () => {
    withAI();
    const user = await makeUser();
    const videoId = await uploadFile(user, video);
    const id = await analyze(user, videoId);
    stub.handler = () => ({ __status: 401, body: { type: "error", error: { type: "authentication_error", message: "invalid" } } });
    await runAnalysis(id);
    const status = await analysisStatus(user, id);
    expect(status.status).toBe("failed");
    expect(status.errorMessage).toMatch(/credencial/);
    expect((await usageSummary(user)).used).toBe(0);
    stub.handler = null;
    await retryAnalysis(user, id);
    await runAnalysis(id);
    expect((await analysisStatus(user, id)).status).toBe("completed");
    expect((await usageSummary(user)).used).toBe(10);
  });

  it("trata la negativa del modelo como un resultado final", async () => {
    withAI();
    const user = await makeUser();
    const id = await analyze(user, await uploadFile(user, video));
    stub.handler = () => ({ __stop: "refusal" });
    await runAnalysis(id);
    expect((await load(id))!).toMatchObject({ status: "failed", errorCode: "ai_refusal" });
  });
});

describe("archivos problemáticos", () => {
  it("rechaza un archivo con cabecera válida pero sin video y borra el original", async () => {
    const fake = path.join(os.tmpdir(), "viral-fake.mp4");
    await fs.writeFile(fake, Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(4000)]));
    const user = await makeUser();
    const videoId = await uploadFile(user, fake);
    const id = await analyze(user, videoId);
    await runAnalysis(id);
    expect((await load(id))!.status).toBe("failed");
    const row = await db().query.videos.findFirst({ where: eq(schema.videos.id, videoId) });
    expect(row!.status).toBe("rejected");
    await expect(fs.stat(localPath(row!.storageKey))).rejects.toThrow();
    expect((await usageSummary(user)).used).toBe(0);
  });

  it("borra todo el rastro al eliminar un video", async () => {
    const user = await makeUser();
    const videoId = await uploadFile(user, video);
    const id = await analyze(user, videoId);
    await runAnalysis(id);
    const row = await db().query.videos.findFirst({ where: eq(schema.videos.id, videoId) });
    await deleteVideo(user, videoId);
    expect(await load(id)).toBeUndefined();
    await expect(fs.stat(path.dirname(localPath(row!.storageKey)))).rejects.toThrow();
  });
});
