import { route } from "@/server/http";
import { deletePublication } from "@/server/services/publications";

export const DELETE = route<{ id: string }>(({ user, params }) => deletePublication(user.id, params.id));
