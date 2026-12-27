import { route } from "@/server/http";
import { analysisStatus } from "@/server/services/analyses";

export const GET = route<{ id: string }>(({ user, params }) => analysisStatus(user.id, params.id));
