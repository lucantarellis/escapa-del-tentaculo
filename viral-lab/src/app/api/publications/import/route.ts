import { body, csvSchema, route } from "@/server/http";
import { importPublications } from "@/server/services/publications";

export const POST = route(async ({ req, user }) => importPublications(user.id, (await body(req, csvSchema)).csv));
