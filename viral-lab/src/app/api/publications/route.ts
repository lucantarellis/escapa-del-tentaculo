import { body, route } from "@/server/http";
import { publicationSchema, savePublication } from "@/server/services/publications";

export const POST = route(async ({ req, user }) => savePublication(user.id, await body(req, publicationSchema)));
