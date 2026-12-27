import { body, route } from "@/server/http";
import { profileSchema, saveProfile } from "@/server/services/profile";

/** Parcial: la configuración del mercado y el perfil creativo guardan por separado. */
export const PATCH = route(async ({ req, user }) => {
  const input = await body(req, profileSchema.partial());
  await saveProfile(user.id, input);
});
