import { env } from "@/server/env";
import { localStorageDriver } from "./local";
import { s3StorageDriver } from "./s3";
import type { StorageDriver } from "./types";

export function storage(): StorageDriver {
  return env().STORAGE_DRIVER === "s3" ? s3StorageDriver : localStorageDriver;
}

export const storageKeys = {
  videoPrefix: (userId: string, videoId: string) => `u/${userId}/videos/${videoId}`,
  source: (userId: string, videoId: string, ext: string) => `u/${userId}/videos/${videoId}/source${ext}`,
  thumbnail: (userId: string, videoId: string) => `u/${userId}/videos/${videoId}/thumb.jpg`,
  frame: (userId: string, videoId: string, analysisId: string, index: number) =>
    `u/${userId}/videos/${videoId}/${analysisId}/frame-${String(index).padStart(3, "0")}.jpg`,
};
