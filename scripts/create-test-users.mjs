// Crée les comptes de test (exploitant, chauffeur, commercial VO) dans l'entreprise existante.
// Les mots de passe sont générés et écrits dans .env.local (jamais affichés).
// Prérequis : migrations appliquées + compte admin déjà créé (il crée l'entreprise).
// Usage : npm run users:test
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const ENV_FILE = ".env.local";
if (!existsSync(ENV_FILE)) throw new Error(".env.local introuvable.");

const env = Object.fromEntries(
  readFileSync(ENV_FILE, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: companies, error: cErr } = await db.from("companies").select("id, name").order("created_at").limit(1);
if (cErr) throw cErr;
if (!companies.length) {
  console.error("Aucune entreprise : créez d'abord le compte admin (Authentication → Users → Add user).");
  process.exit(1);
}
const company = companies[0];

const ACCOUNTS = [
  { envKey: "TEST_EXPLOITANT", role: "exploitant", email: "exploitant@example.com", fullName: "Julie Exploitation" },
  { envKey: "TEST_CHAUFFEUR", role: "chauffeur", email: "chauffeur@example.com", fullName: "Karim Benali" },
  { envKey: "TEST_COMMERCIAL_VO", role: "commercial_vo", email: "commercial@example.com", fullName: "Thomas Vente" },
];

for (const acc of ACCOUNTS) {
  if (env[`${acc.envKey}_PASSWORD`]) {
    console.log(`= ${acc.role} : déjà présent dans .env.local, ignoré`);
    continue;
  }
  const password = randomBytes(12).toString("base64url");
  const { data, error } = await db.auth.admin.createUser({
    email: acc.email,
    password,
    email_confirm: true,
    app_metadata: { role: acc.role, company_id: company.id },
    user_metadata: { full_name: acc.fullName },
  });
  if (error) {
    console.error(`✗ ${acc.role} : ${error.message}`);
    continue;
  }

  // Le chauffeur a besoin d'une fiche chauffeur liée à son compte.
  if (acc.role === "chauffeur") {
    const [first, ...rest] = acc.fullName.split(" ");
    const { error: dErr } = await db.from("drivers").insert({
      company_id: company.id,
      profile_id: data.user.id,
      first_name: first,
      last_name: rest.join(" "),
      email: acc.email,
      license_categories: ["B", "C", "CE"],
    });
    if (dErr) console.error(`  fiche chauffeur : ${dErr.message}`);
  }

  appendFileSync(
    ENV_FILE,
    `\n# Compte de test ${acc.role} (généré)\n${acc.envKey}_EMAIL=${acc.email}\n${acc.envKey}_PASSWORD=${password}\n`,
  );
  console.log(`✓ ${acc.role} : ${acc.email} créé dans « ${company.name} »`);
}
