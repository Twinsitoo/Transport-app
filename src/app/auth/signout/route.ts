import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Déconnexion forcée (compte désactivé ou sans profil). */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = request.nextUrl.searchParams.get("reason") === "inactive" ? "inactive" : "signout";
  return NextResponse.redirect(new URL(`/login?error=${reason}`, request.url));
}
