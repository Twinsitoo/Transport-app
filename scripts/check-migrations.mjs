// Valide les migrations dans un Postgres embarqué (PGlite) avec des stubs Supabase,
// puis teste les règles RLS par rôle et les triggers métier.
// Usage : npm run db:check
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2] ?? fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const db = new PGlite();

const stubs = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
grant execute on function auth.uid() to authenticated, anon;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'),1)-1] $$;
grant execute on function storage.foldername(text) to authenticated;
create publication supabase_realtime;
`;
await db.exec(stubs);

for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  try {
    await db.exec(readFileSync(join(dir, f), "utf8"));
    console.log("OK   ", f);
  } catch (e) {
    console.log("FAIL ", f, "\n     ", e.message);
    process.exit(1);
  }
}

const q = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (uid, fn) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
const expectFail = async (label, fn) => {
  try { await fn(); console.log("FAIL  (aurait dû échouer)", label); process.exitCode = 1; }
  catch (e) { console.log("OK    refusé :", label, "→", e.message.slice(0, 70)); }
};
const check = (label, cond, extra = "") => {
  console.log(cond ? "OK   " : "FAIL ", label, extra);
  if (!cond) process.exitCode = 1;
};

// --- Utilisateurs
const [admin] = await q(`insert into auth.users (email) values ('admin@test.fr') returning id`);
const co = (await q(`select company_id, role from public.profiles where id = $1`, [admin.id]))[0];
check("1er utilisateur = admin + entreprise créée", co.role === "admin");
check("12 automatisations par défaut", (await q(`select count(*)::int n from public.automations`))[0].n === 12);
check("3 règles tarifaires", (await q(`select count(*)::int n from public.pricing_rules`))[0].n === 3);

const mk = async (email, role) => (await q(
  `insert into auth.users (email, raw_app_meta_data) values ($1, jsonb_build_object('role', $2::text, 'company_id', $3::text)) returning id`,
  [email, role, co.company_id]))[0].id;
const exploit = await mk("exploit@test.fr", "exploitant");
const chauffeur = await mk("chauffeur@test.fr", "chauffeur");
const vo = await mk("vo@test.fr", "commercial_vo");
const intrus = (await q(`insert into auth.users (email) values ('sans-role@test.fr') returning id`))[0].id;
check("utilisateur sans rôle → chauffeur", (await q(`select role from public.profiles where id=$1`, [intrus]))[0].role === "chauffeur");

// --- Données par l'admin
const ids = await as(admin.id, async () => {
  const [client] = await q(`insert into public.clients (company_id, company_name, category) values ($1, 'Garage Durand', 'garage') returning id`, [co.company_id]);
  const [driver] = await q(`insert into public.drivers (company_id, profile_id, first_name, last_name, license_expiry) values ($1, $2, 'Karim', 'B.', current_date + 10) returning id`, [co.company_id, chauffeur]);
  const [truck] = await q(`insert into public.trucks (company_id, name, plate, ct_expiry) values ($1, 'Porteur 1', 'AB-123-CD', current_date - 1) returning id`, [co.company_id]);
  const [m1] = await q(`insert into public.missions (company_id, client_id, pickup_address, pickup_city, delivery_address, delivery_city, driver_id, truck_id, price_ht, status, planned_delivery_at)
    values ($1,$2,'1 rue A, Lyon','Lyon','2 rue B, Marseille','Marseille',$3,$4,450,'planifiee', now() - interval '1 day') returning id, number`, [co.company_id, client.id, driver.id, truck.id]);
  const [m2] = await q(`insert into public.missions (company_id, client_id, pickup_address, delivery_address, price_ht) values ($1,$2,'X','Y',300) returning id, number`, [co.company_id, client.id]);
  const [veh] = await q(`insert into public.vehicles_stock (company_id, make, model, status, purchase_price, purchase_date, target_sale_price) values ($1,'Renault','Clio IV','en_vente',8000,current_date - 75,11500) returning id, reference`, [co.company_id]);
  await q(`insert into public.vehicle_costs (company_id, vehicle_id, label, amount_ht, category) values ($1,$2,'Pneus',400,'pneumatiques'),($1,$2,'Nettoyage',120,'nettoyage')`, [co.company_id, veh.id]);
  return { client: client.id, m1, m2, veh };
});
check("numéro de mission auto", ids.m1.number === 1 && ids.m2.number === 2);
check("référence VO auto", ids.veh.reference === "VO-0001");

// --- Chauffeur
await as(chauffeur, async () => {
  const ms = await q(`select id from public.missions`);
  check("chauffeur : ne voit que sa mission", ms.length === 1 && ms[0].id === ids.m1.id);
  check("chauffeur : ne voit pas le stock VO", (await q(`select id from public.vehicles_stock`)).length === 0);
  check("chauffeur : voit le client de sa mission", (await q(`select id from public.clients`)).length === 1);
  check("chauffeur : pas de factures", (await q(`select id from public.invoices`)).length === 0);
  check("chauffeur : voit uniquement son profil", (await q(`select id from public.profiles`)).length === 1);
  check("chauffeur : voit le porteur de sa mission", (await q(`select id from public.trucks`)).length === 1);
  await expectFail("chauffeur change son rôle", () => q(`update public.profiles set role='admin' where id=$1`, [chauffeur]));
  const upd = await q(`update public.missions set price_ht = 1 where id=$1 returning id`, [ids.m1.id]);
  check("chauffeur : ne modifie pas la mission", upd.length === 0);
  await q(`insert into public.delivery_reports (company_id, mission_id, kind, signer_name) values ($1,$2,'livraison','M. Client')`, [co.company_id, ids.m1.id]);
  check("chauffeur : crée un PV sur sa mission", true);
  await expectFail("chauffeur : PV sur une autre mission", () =>
    q(`insert into public.delivery_reports (company_id, mission_id) values ($1,$2)`, [co.company_id, ids.m2.id]));
});

await as(intrus, async () => {
  check("inscrit sans rôle : ne voit aucun porteur", (await q(`select id from public.trucks`)).length === 0);
  check("inscrit sans rôle : ne voit aucune mission", (await q(`select id from public.missions`)).length === 0);
});

// --- Commercial VO
await as(vo, async () => {
  check("VO : voit le stock", (await q(`select id from public.vehicles_stock`)).length === 1);
  await expectFail("VO : modifie une mission", async () => {
    const r = await q(`update public.missions set price_ht = 1 where id=$1 returning id`, [ids.m1.id]);
    if (r.length === 0) throw new Error("0 ligne modifiée");
  });
  await q(`update public.vehicles_stock set status='vendu', sold_price=11200 where id=$1`, [ids.veh.id]);
  const [mg] = await q(`select margin, days_in_stock, cost_price from public.v_vehicle_margins where id=$1`, [ids.veh.id]);
  check("VO : marge = 11200 - 8000 - 520", Number(mg.margin) === 2680, JSON.stringify(mg));
  await expectFail("VO : lit les automatisations", async () => {
    const r = await q(`select id from public.automations`);
    if (r.length === 0) throw new Error("0 ligne");
  });
});

// --- Exploitant : livraison → facture
await as(exploit, async () => {
  await q(`update public.missions set status='livree' where id=$1`, [ids.m1.id]);
  const inv = await q(`select id, status, number, total_ht, total_ttc from public.invoices where mission_id=$1`, [ids.m1.id]);
  check("livrée → facture brouillon créée", inv.length === 1 && inv[0].status === "brouillon" && inv[0].number === null, JSON.stringify(inv[0]));
  check("totaux recalculés (450 HT / 540 TTC)", Number(inv[0].total_ht) === 450 && Number(inv[0].total_ttc) === 540);
  await q(`update public.invoices set status='envoyee' where id=$1`, [inv[0].id]);
  const [n] = await q(`select number from public.invoices where id=$1`, [inv[0].id]);
  check("numéro attribué à l'émission", /^F-\d{4}-0001$/.test(n.number), n.number);
  await q(`insert into public.payments (company_id, invoice_id, amount) values ($1,$2,540)`, [co.company_id, inv[0].id]);
  const [p] = await q(`select status, amount_paid from public.invoices where id=$1`, [inv[0].id]);
  check("paiement complet → payée", p.status === "payee", JSON.stringify(p));
  check("exploitant : ne voit pas les automatisations", (await q(`select id from public.automations`)).length === 0);
  const feed = await q(`select title, amount from public.activity_feed order by created_at`);
  check("fil d'activité alimenté", feed.length >= 3, JSON.stringify(feed.map((f) => f.title)));
  const alerts = await q(`select type, title from public.v_alerts order by type`);
  check("alertes consolidées", alerts.length >= 2, JSON.stringify(alerts.map((a) => a.type)));
});

await as(admin.id, async () => {
  const rev = await q(`select * from public.v_monthly_revenue`);
  check("CA mensuel", rev.length === 1 && Number(rev[0].transport_ht) === 450, JSON.stringify(rev));
  const a = await q(`select type from public.v_alerts`);
  check("admin : alertes (chauffeur, porteur)", a.some((x) => x.type === "driver_document") && a.some((x) => x.type === "truck_deadline"));
});


// --- Journal des trajets et tickets carburant
const andy = await mk("andy@test.fr", "chauffeur");
const trip = await as(admin.id, async () => {
  const [dA] = await q(`insert into public.drivers (company_id, profile_id, first_name, last_name) values ($1, $2, 'Andy', '') returning id`, [co.company_id, andy]);
  const [dK] = await q(`select id from public.drivers where profile_id = $1`, [chauffeur]);
  const [t1] = await q(`insert into public.trips (company_id, driver_id, start_date, departure, destination, vehicle_plate, vehicle_model)
    values ($1,$2,current_date,'Lyon','Grenoble','AB-123-CD','Peugeot 308 SW 1.5 BlueHDi') returning id`, [co.company_id, dK.id]);
  const [t2] = await q(`insert into public.trips (company_id, driver_id, start_date, departure, destination, vehicle_plate, vehicle_model)
    values ($1,$2,current_date,'Lyon','Annecy','EF-456-GH','Renault Clio V') returning id`, [co.company_id, dA.id]);
  return { t1: t1.id, t2: t2.id, dK: dK.id, dA: dA.id };
});
await as(andy, async () => {
  const ts = await q(`select id from public.trips`);
  check("conducteur : ne voit que ses trajets", ts.length === 1 && ts[0].id === trip.t2);
  const [tk] = await q(`insert into public.fuel_tickets (company_id, trip_id, driver_id, ticket_date, amount_ttc, image_path)
    values ($1,$2,$3,current_date,82.35,'x/y/ticket.jpg') returning driver_id`, [co.company_id, trip.t2, trip.dK]);
  check("ticket : conducteur forcé à celui du trajet", tk.driver_id === trip.dA);
  await expectFail("conducteur : ticket sur le trajet d'un autre", () =>
    q(`insert into public.fuel_tickets (company_id, trip_id, driver_id, ticket_date, amount_ttc, image_path) values ($1,$2,$3,current_date,10,'z')`, [co.company_id, trip.t1, trip.dA]));
  await expectFail("conducteur : trajet au nom d'un autre", () =>
    q(`insert into public.trips (company_id, driver_id, start_date, departure, destination, vehicle_plate, vehicle_model) values ($1,$2,current_date,'A','B','C','D')`, [co.company_id, trip.dK]));
});
await as(chauffeur, async () => {
  check("autre conducteur : ne voit pas les tickets d'Andy", (await q(`select id from public.fuel_tickets`)).length === 0);
});
await as(admin.id, async () => {
  check("patron : voit tous les trajets", (await q(`select id from public.trips`)).length === 2);
  await q(`update public.trips set driver_id = $1 where id = $2`, [trip.dK, trip.t2]);
  const [tk] = await q(`select driver_id from public.fuel_tickets where trip_id = $1`, [trip.t2]);
  check("changement de conducteur : les tickets suivent", tk.driver_id === trip.dK);
});

// Trajet pré-ajouté par le patron, complété par le conducteur
const planned = await as(admin.id, async () => {
  const [p] = await q(`insert into public.trips (company_id, driver_id, start_date, departure, destination)
    values ($1,$2,current_date,'Lyon','Valence') returning id, completed_at`, [co.company_id, trip.dA]);
  check("patron : pré-ajoute un trajet sans véhicule", p.completed_at === null);
  return p.id;
});
await as(andy, async () => {
  check("conducteur : voit le trajet pré-ajouté", (await q(`select id from public.trips where id = $1`, [planned])).length === 1);
  await expectFail("validation impossible sans véhicule", () => q(`update public.trips set completed_at = now() where id = $1`, [planned]));
  await q(`update public.trips set vehicle_plate = 'AB-123-CD', vehicle_model = 'Renault Master III', km = 104, completed_at = now() where id = $1`, [planned]);
  const [r] = await q(`select completed_at from public.trips where id = $1`, [planned]);
  check("conducteur : complète et valide le trajet", r.completed_at !== null);
});

// Isolation entre entreprises
const [other] = await q(`insert into public.companies (name) values ('Concurrent') returning id`);
const stranger = (await q(`insert into auth.users (email, raw_app_meta_data) values ('x@autre.fr', jsonb_build_object('company_id', $1::text)) returning id`, [other.id]))[0].id;
await as(stranger, async () => {
  check("autre entreprise : 1er utilisateur admin", (await q(`select role from public.profiles where id=$1`, [stranger]))[0].role === "admin");
  check("isolation : aucune mission visible", (await q(`select id from public.missions`)).length === 0);
  check("isolation : aucun client visible", (await q(`select id from public.clients`)).length === 0);
});

console.log(process.exitCode ? "\n❌ ÉCHECS" : "\n✅ Tout est bon");
