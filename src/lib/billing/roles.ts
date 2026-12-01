import type { Role } from "@/lib/auth/roles";
import type { Invoice } from "@/lib/data/types";

/** Types de facture qu'un rôle peut créer (même règle que la RLS). */
export function allowedInvoiceKinds(role: Role): Invoice["kind"][] {
  if (role === "admin") return ["transport", "vente_vo", "autre"];
  if (role === "exploitant") return ["transport", "autre"];
  if (role === "commercial_vo") return ["vente_vo"];
  return [];
}
