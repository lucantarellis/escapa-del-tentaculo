import { route } from "@/server/http";
import { getComparison } from "@/server/services/comparisons";

export const GET = route<{ id: string }>(async ({ user, params }) => {
  const { id, status } = await getComparison(user.id, params.id);
  return { id, status };
});
