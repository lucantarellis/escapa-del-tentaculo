import { body, route } from "@/server/http";
import { alertPreferencesSchema, saveAlertPreferences } from "@/server/services/profile";

export const PUT = route(async ({ req, user }) => {
  await saveAlertPreferences(user.id, await body(req, alertPreferencesSchema));
});
