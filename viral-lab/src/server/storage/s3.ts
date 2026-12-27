import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/server/env";
import { assertSafeKey, signedExpiry, type StorageDriver } from "./types";

let client: S3Client | null = null;
function s3(): S3Client {
  const e = env();
  client ??= new S3Client({
    region: e.S3_REGION,
    endpoint: e.S3_ENDPOINT,
    forcePathStyle: e.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY! },
    // Supabase Storage y R2 no aceptan los checksums nuevos en URLs prefirmadas.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}
const bucket = () => env().S3_BUCKET!;

/** Sirve para Supabase Storage (endpoint S3), Cloudflare R2, MinIO y AWS S3. */
export const s3StorageDriver: StorageDriver = {
  id: "s3",
  async createUploadTarget(key, { contentType, sizeBytes, expiresInSec }) {
    assertSafeKey(key);
    const command = new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: contentType, ContentLength: sizeBytes });
    const url = await getSignedUrl(s3(), command, {
      expiresIn: expiresInSec,
      signableHeaders: new Set(["content-type", "content-length", "host"]),
    });
    return { url, method: "PUT", headers: { "Content-Type": contentType } };
  },
  async signedUrl(key) {
    assertSafeKey(key);
    const expiresIn = signedExpiry() - Math.floor(Date.now() / 1000);
    return getSignedUrl(s3(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn });
  },
  async putFile(key, localPath, contentType) {
    assertSafeKey(key);
    const { size } = await stat(localPath);
    await s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: createReadStream(localPath), ContentLength: size, ContentType: contentType }));
  },
  async downloadTo(key, localPath) {
    assertSafeKey(key);
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
    await pipeline(res.Body as Readable, createWriteStream(localPath));
  },
  async size(key) {
    assertSafeKey(key);
    try {
      const res = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
      return res.ContentLength ?? null;
    } catch (error) {
      if ((error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return null;
      throw error;
    }
  },
  async readHead(key, bytes) {
    assertSafeKey(key);
    const res = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: `bytes=0-${bytes - 1}` }));
    return Buffer.from(await res.Body!.transformToByteArray());
  },
  async deletePrefix(prefix) {
    assertSafeKey(prefix);
    let token: string | undefined;
    do {
      const page = await s3().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: `${prefix}/`, ContinuationToken: token }));
      const objects = (page.Contents ?? []).map((o) => ({ Key: o.Key! }));
      if (objects.length) await s3().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: objects, Quiet: true } }));
      token = page.NextContinuationToken;
    } while (token);
  },
};
