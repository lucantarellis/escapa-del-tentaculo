import type { VideoDetail } from "@/server/services/analyses";
import data from "./data.json";

type Detail = { video: VideoDetail["video"]; analysis: NonNullable<VideoDetail["analysis"]> };

/** Un análisis real de un video propio, congelado. Se regenera con `npm run demo:build`. */
export function demoDetail(): Detail {
  const { video, analysis } = data as unknown as Detail;
  return {
    video: { ...video, createdAt: new Date(video.createdAt) },
    analysis: { ...analysis, createdAt: new Date(analysis.createdAt), completedAt: new Date(analysis.completedAt!) },
  };
}
