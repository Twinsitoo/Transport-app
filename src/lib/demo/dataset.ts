/**
 * Jeu de données de démonstration réaliste et déterministe.
 * Les dates sont calculées par rapport à « today » : le dashboard reste parlant
 * quel que soit le jour. Sert au mode démo et au script de remplissage (seed).
 *
 * Volumes : 1 entreprise, 8 clients, 5 fournisseurs, 3 chauffeurs, 3 porteurs,
 * 20 missions, 25 véhicules (15 en stock, 10 vendus), 12 mois de factures.
 */
import { ARES_LOGO_DATA_URL } from "./ares-logo";
import { AUTOMATION_CATALOG } from "../automations/catalog";
import type { PricingRule } from "../pricing";
import type {
  DeliveryReport,
  FuelTicket,
  Trip,
  ActivityItem,
  Client,
  Company,
  Driver,
  DocumentRow,
  DriverAbsence,
  InvoiceLine,
  Payment,
  Quote,
  QuoteLine,
  AutomationLog,
  AutomationRow,
  VehiclePhoto,
  RequestStatus,
  TransportRequest,
  Invoice,
  Mission,
  MissionVehicle,
  Profile,
  Supplier,
  Truck,
  VehicleCost,
  VehicleStock,
} from "../data/types";

export type DemoDataset = {
  company: Company;
  pricingRules: PricingRule[];
  requests: TransportRequest[];
  absences: DriverAbsence[];
  vehiclePhotos: VehiclePhoto[];
  invoiceLines: InvoiceLine[];
  payments: Payment[];
  quotes: Quote[];
  quoteLines: QuoteLine[];
  automations: AutomationRow[];
  automationLogs: AutomationLog[];
  documents: DocumentRow[];
  profiles: Profile[];
  clients: Client[];
  suppliers: Supplier[];
  drivers: Driver[];
  trucks: Truck[];
  missions: Mission[];
  missionVehicles: MissionVehicle[];
  deliveryReports: DeliveryReport[];
  trips: Trip[];
  fuelTickets: FuelTicket[];
  vehicles: VehicleStock[];
  vehicleCosts: VehicleCost[];
  invoices: Invoice[];
  activity: ActivityItem[];
};

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** UUID stable dérivé d'un préfixe et d'un index (lisible en debug). */
function uid(prefix: number, n: number): string {
  const hex = (prefix * 1_000_000 + n).toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

const DAY = 86_400_000;
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const at = (d: Date, hour: number, min = 0) => {
  const x = new Date(d);
  x.setUTCHours(hour - 1, min, 0, 0); // ≈ heure de Paris (UTC+1 en hiver)
  return x.toISOString();
};
const round2 = (n: number) => Math.round(n * 100) / 100;

const CITIES = {
  lyon: { name: "Lyon", lat: 45.764, lng: 4.8357, street: "12 rue Garibaldi", cp: "69003" },
  marseille: { name: "Marseille", lat: 43.2965, lng: 5.3698, street: "45 boulevard Michelet", cp: "13008" },
  paris: { name: "Paris", lat: 48.8566, lng: 2.3522, street: "8 avenue de la Porte d'Ivry", cp: "75013" },
  lille: { name: "Lille", lat: 50.6292, lng: 3.0573, street: "120 rue Nationale", cp: "59000" },
  nantes: { name: "Nantes", lat: 47.2184, lng: -1.5536, street: "3 quai de la Fosse", cp: "44000" },
  bordeaux: { name: "Bordeaux", lat: 44.8378, lng: -0.5792, street: "27 cours de la Marne", cp: "33800" },
  toulouse: { name: "Toulouse", lat: 43.6047, lng: 1.4442, street: "14 route de Narbonne", cp: "31400" },
  grenoble: { name: "Grenoble", lat: 45.1885, lng: 5.7245, street: "5 avenue Alsace-Lorraine", cp: "38000" },
  dijon: { name: "Dijon", lat: 47.322, lng: 5.0415, street: "60 rue d'Auxonne", cp: "21000" },
  saintEtienne: { name: "Saint-Étienne", lat: 45.4397, lng: 4.3872, street: "18 rue de la Montat", cp: "42100" },
  montpellier: { name: "Montpellier", lat: 43.6108, lng: 3.8767, street: "220 avenue de la Mer", cp: "34000" },
  strasbourg: { name: "Strasbourg", lat: 48.5734, lng: 7.7521, street: "9 route du Rhin", cp: "67100" },
  clermont: { name: "Clermont-Ferrand", lat: 45.7772, lng: 3.087, street: "33 boulevard Lavoisier", cp: "63000" },
  annecy: { name: "Annecy", lat: 45.8992, lng: 6.1294, street: "4 avenue de Genève", cp: "74000" },
  rennes: { name: "Rennes", lat: 48.1173, lng: -1.6778, street: "71 route de Lorient", cp: "35000" },
  nice: { name: "Nice", lat: 43.7102, lng: 7.262, street: "15 boulevard René Cassin", cp: "06200" },
} as const;
type CityKey = keyof typeof CITIES;

function distanceKm(a: CityKey, b: CityKey) {
  const A = CITIES[a];
  const B = CITIES[b];
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(B.lat - A.lat);
  const dLng = toRad(B.lng - A.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(A.lat)) * Math.cos(toRad(B.lat)) * Math.sin(dLng / 2) ** 2;
  // Distance routière ≈ distance à vol d'oiseau × 1,25
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1.25);
}

// ---------------------------------------------------------------------------
// Génération
// ---------------------------------------------------------------------------

export const DEMO_COMPANY_ID = uid(1, 1);
export const DEMO_ADMIN_ID = uid(2, 1);

export function buildDemoDataset(today: Date): DemoDataset {
  const rand = rng(20261201);
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (min: number, max: number) => min + rand() * (max - min);
  const int = (min: number, max: number) => Math.round(between(min, max));
  const ts = (d: Date) => d.toISOString();
  const C = DEMO_COMPANY_ID;

  const company: Company = {
    id: C,
    name: "Ares Motors",
    siret: "912 345 678 00003",
    vat_number: "FR 27 912345678",
    address: "14 avenue des Frères Lumière",
    postal_code: "69008",
    city: "Lyon",
    phone: "04 78 00 12 34",
    email: "contact@exemple-aresmotors.fr",
    iban: "FR08 3000 4000 0500 0012 3456 789",
    dormant_stock_days: 60,
    legal_form: "SAS",
    share_capital: 20000,
    rcs: "RCS Lyon 912 345 678",
    ape_code: "4941B",
    bic: "AGRIFRPP",
    bank_name: "Banque Exemple",
    website: null,
    legal_mentions: null,
    payment_terms_days: 30,
    late_penalty_rate: 10,
    default_vat_rate: 20,
    invoice_prefix: "F",
    quote_prefix: "D",
    logo_path: ARES_LOGO_DATA_URL,
  };

  const profiles: Profile[] = [
    { id: DEMO_ADMIN_ID, company_id: C, role: "admin", full_name: "Kevin", email: "kevin@example.com", phone: null, is_active: true },
    { id: uid(2, 4), company_id: C, role: "chauffeur", full_name: "Elodie", email: "elodie@example.com", phone: null, is_active: true },
    { id: uid(2, 5), company_id: C, role: "chauffeur", full_name: "Andy", email: "andy@example.com", phone: null, is_active: true },
  ];

  // --- Clients -------------------------------------------------------------
  const clientDefs: [string, Client["type"], Client["category"], string | null, string | null, string | null, CityKey][] = [
    ["Garage Durand", "b2b", "garage", null, "Pierre", "Durand", "lyon"],
    ["LocAuto Nord", "b2b", "loueur", null, "Claire", "Dubois", "lille"],
    ["Concession Ouest Automobiles", "b2b", "concession", null, "Hugo", "Lemoine", "nantes"],
    ["Rent & Drive Sud", "b2b", "loueur", null, "Inès", "Garcia", "marseille"],
    ["Garage des Alpes", "b2b", "garage", null, "Paul", "Girard", "grenoble"],
    ["Vallée Auto Distribution", "b2b", "concession", null, "Camille", "Roux", "saintEtienne"],
    ["", "b2c", "particulier", null, "Marc", "Petit", "bordeaux"],
    ["", "b2c", "particulier", null, "Sophie", "Laurent", "dijon"],
  ];
  const clients: Client[] = clientDefs.map(([companyName, type, category, , first, last, city], i) => {
    const c = CITIES[city];
    const display = companyName || `${first} ${last}`;
    return {
      id: uid(3, i + 1),
      company_id: C,
      type,
      category,
      company_name: companyName || null,
      first_name: first,
      last_name: last,
      display_name: display,
      email: `${(first ?? "contact").toLowerCase()}.${(last ?? "").toLowerCase()}@example.com`,
      phone: `0${int(1, 6)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)} ${int(10, 99)}`,
      address: c.street,
      postal_code: c.cp,
      city: c.name,
      created_at: ts(addDays(today, -int(200, 700))),
    };
  });
  // Poids commerciaux : les loueurs et concessions pèsent plus lourd
  const clientWeights = [14, 22, 18, 20, 8, 12, 3, 3];
  const weightedClient = () => {
    const total = clientWeights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let i = 0; i < clients.length; i++) {
      r -= clientWeights[i];
      if (r <= 0) return clients[i];
    }
    return clients[0];
  };

  // --- Fournisseurs ----------------------------------------------------------
  const suppliers: Supplier[] = [
    { id: uid(4, 1), company_id: C, category: "garage", name: "Mécanique Express Vénissieux", contact_name: "Ali Haddad", phone: "04 72 11 22 33", email: "atelier@example.com", city: "Vénissieux" },
    { id: uid(4, 2), company_id: C, category: "carrossier", name: "Carrosserie du Rhône", contact_name: "Jean Perret", phone: "04 78 44 55 66", email: "carrosserie@example.com", city: "Villeurbanne" },
    { id: uid(4, 3), company_id: C, category: "controle_technique", name: "CT Lyon Est", contact_name: null, phone: "04 78 77 88 99", email: "ct@example.com", city: "Bron" },
    { id: uid(4, 4), company_id: C, category: "encheres", name: "Enchères VO Centre-Est", contact_name: "Service acheteurs", phone: "04 73 12 12 12", email: "encheres@example.com", city: "Clermont-Ferrand" },
    { id: uid(4, 5), company_id: C, category: "nettoyage", name: "Clean Auto Pro", contact_name: "Laura Simon", phone: "06 12 34 56 78", email: "clean@example.com", city: "Lyon" },
  ];

  // --- Chauffeurs & porteurs -----------------------------------------------
  const drivers: Driver[] = [
    { id: uid(5, 1), company_id: C, profile_id: uid(2, 4), first_name: "Elodie", last_name: "", full_name: "Elodie", phone: "06 11 22 33 44", email: "elodie@example.com",
      license_expiry: isoDate(addDays(today, 900)), fimo_fco_expiry: isoDate(addDays(today, 21)), medical_expiry: isoDate(addDays(today, 240)), driver_card_expiry: isoDate(addDays(today, 400)), status: "actif", color: "#1f2023" },
    { id: uid(5, 2), company_id: C, profile_id: uid(2, 5), first_name: "Andy", last_name: "", full_name: "Andy", phone: "06 22 33 44 55", email: "andy@example.com",
      license_expiry: isoDate(addDays(today, 1300)), fimo_fco_expiry: isoDate(addDays(today, 600)), medical_expiry: isoDate(addDays(today, 6)), driver_card_expiry: isoDate(addDays(today, 700)), status: "actif", color: "#5f6b7a" },
    { id: uid(5, 3), company_id: C, profile_id: DEMO_ADMIN_ID, first_name: "Kevin", last_name: "", full_name: "Kevin", phone: "06 33 44 55 66", email: "kevin@example.com",
      license_expiry: isoDate(addDays(today, 2000)), fimo_fco_expiry: isoDate(addDays(today, 900)), medical_expiry: isoDate(addDays(today, 500)), driver_card_expiry: isoDate(addDays(today, 820)), status: "actif", color: "#7a2a08" },
  ];

  const trucks: Truck[] = [
    { id: uid(6, 1), company_id: C, name: "Porte-voitures 8 places", type: "porte_voitures", plate: "FG-482-KL", brand: "Iveco", model: "Stralis", capacity: 8,
      ct_expiry: isoDate(addDays(today, -3)), insurance_expiry: isoDate(addDays(today, 180)), next_service_date: isoDate(addDays(today, 45)), tachograph_expiry: isoDate(addDays(today, 300)), status: "en_mission" },
    { id: uid(6, 2), company_id: C, name: "Plateau dépanneuse", type: "plateau", plate: "GH-219-PM", brand: "Renault", model: "Master", capacity: 1,
      ct_expiry: isoDate(addDays(today, 150)), insurance_expiry: isoDate(addDays(today, 25)), next_service_date: isoDate(addDays(today, 90)), tachograph_expiry: isoDate(addDays(today, 500)), status: "disponible" },
    { id: uid(6, 3), company_id: C, name: "Porte-voitures 4 places", type: "porte_voitures", plate: "EK-731-RT", brand: "Mercedes", model: "Actros", capacity: 4,
      ct_expiry: isoDate(addDays(today, 260)), insurance_expiry: isoDate(addDays(today, 200)), next_service_date: isoDate(addDays(today, 12)), tachograph_expiry: isoDate(addDays(today, 30)), status: "en_mission" },
  ];

  // --- Véhicules VO -----------------------------------------------------------
  const MODELS: [string, string, string, VehicleStock["energy"], VehicleStock["gearbox"], number][] = [
    ["Renault", "Clio IV", "1.5 dCi 90 Intens", "diesel", "manuelle", 9800],
    ["Peugeot", "308", "1.2 PureTech 130 Allure", "essence", "manuelle", 14500],
    ["Volkswagen", "Golf VII", "1.6 TDI 115 Confortline", "diesel", "manuelle", 15200],
    ["Citroën", "C3", "1.2 PureTech 83 Shine", "essence", "manuelle", 10900],
    ["Dacia", "Sandero", "TCe 90 Stepway", "essence", "manuelle", 9500],
    ["Toyota", "Yaris", "Hybride 116 Design", "hybride", "automatique", 16800],
    ["Peugeot", "3008", "1.5 BlueHDi 130 GT Line", "diesel", "automatique", 23900],
    ["Renault", "Captur", "TCe 100 Zen", "essence", "manuelle", 13900],
    ["BMW", "Série 1", "118d 150 M Sport", "diesel", "automatique", 21500],
    ["Audi", "A3 Sportback", "30 TFSI 110 S line", "essence", "automatique", 22900],
    ["Mercedes", "Classe A", "180d 116 Progressive", "diesel", "automatique", 24500],
    ["Fiat", "500", "1.2 69 Lounge", "essence", "manuelle", 8900],
    ["Ford", "Fiesta", "1.0 EcoBoost 100 Titanium", "essence", "manuelle", 10500],
    ["Skoda", "Octavia", "2.0 TDI 150 Style", "diesel", "automatique", 19900],
    ["Tesla", "Model 3", "Standard Range Plus", "electrique", "automatique", 29900],
    ["Kia", "Niro", "Hybride 141 Active", "hybride", "automatique", 19500],
    ["Hyundai", "Tucson", "1.6 CRDi 136 Creative", "diesel", "automatique", 24900],
    ["Opel", "Corsa", "1.2 75 Edition", "essence", "manuelle", 9900],
    ["Nissan", "Qashqai", "1.3 DIG-T 140 N-Connecta", "essence", "manuelle", 19800],
    ["Volvo", "XC40", "B3 163 Plus", "hybride", "automatique", 31900],
    ["Mini", "Cooper", "136 Edition", "essence", "automatique", 17900],
    ["Seat", "Leon", "1.5 TSI 130 FR", "essence", "manuelle", 17400],
    ["Renault", "Mégane IV", "1.5 Blue dCi 115 Business", "diesel", "manuelle", 13800],
    ["Peugeot", "208", "1.2 PureTech 100 Allure", "essence", "manuelle", 15900],
    ["Citroën", "C5 Aircross", "1.5 BlueHDi 130 Feel", "diesel", "automatique", 21900],
  ];
  const OPTION_SETS = [
    ["Climatisation automatique", "GPS", "Radar de recul", "Bluetooth", "Régulateur de vitesse"],
    ["Apple CarPlay / Android Auto", "Caméra de recul", "Jantes alliage", "Climatisation"],
    ["Toit panoramique", "Sièges chauffants", "GPS", "Accès sans clé", "Feux LED"],
    ["Climatisation", "Bluetooth", "Limiteur de vitesse"],
    ["Régulateur adaptatif", "Aide au maintien de voie", "Caméra 360°", "GPS", "Hayon électrique"],
  ];
  const COLORS = ["Gris platine", "Blanc nacré", "Noir", "Bleu cobalt", "Rouge flamme", "Gris foncé", "Blanc"];
  const LETTERS = "ABCDEFGHJKLMNPRSTVWXYZ";
  const plate = () =>
    `${pick([...LETTERS])}${pick([...LETTERS])}-${int(100, 999)}-${pick([...LETTERS])}${pick([...LETTERS])}`;

  // 15 en stock : [statut, jours depuis l'achat]
  const stockPlan: [VehicleStock["status"], number | null][] = [
    ["repere", null], ["repere", null],
    ["achete", 4], ["achete", 9],
    ["en_preparation", 12], ["en_preparation", 19], ["en_preparation", 26], ["en_preparation", 33],
    ["en_vente", 21], ["en_vente", 38], ["en_vente", 47], ["en_vente", 68], ["en_vente", 74],
    ["reserve", 29], ["reserve", 88],
  ];
  // 10 vendus : [jours depuis la vente, durée de stock]
  const soldPlan: [number, number][] = [
    [3, 24], [11, 41], [19, 33], [27, 52], [40, 18], [58, 36], [77, 45], [96, 29], [121, 61], [150, 22],
  ];

  const vehicles: VehicleStock[] = [];
  const vehicleCosts: VehicleCost[] = [];
  const COST_TEMPLATES: [VehicleCost["category"], string, number, number, number | null][] = [
    ["transport", "Rapatriement plateau", 180, 420, null],
    ["reparation", "Vidange + filtres", 140, 260, 0],
    ["reparation", "Plaquettes et disques avant", 280, 520, 0],
    ["carrosserie", "Reprise pare-chocs + peinture", 350, 900, 1],
    ["pneumatiques", "4 pneus été", 320, 560, 0],
    ["controle_technique", "Contrôle technique", 78, 89, 2],
    ["nettoyage", "Préparation esthétique complète", 120, 220, 4],
    ["administratif", "Carte grise + frais de dossier", 60, 280, null],
  ];

  const addVehicle = (
    i: number,
    status: VehicleStock["status"],
    purchaseDaysAgo: number | null,
    soldDaysAgo: number | null,
  ) => {
    const [make, model, version, energy, gearbox, basePrice] = MODELS[i % MODELS.length];
    const year = int(2016, 2022);
    const ageFactor = 1 - (2023 - year) * 0.06;
    const sale = Math.round((basePrice * ageFactor) / 100) * 100;
    const purchase = Math.round((sale * between(0.66, 0.78)) / 50) * 50;
    const id = uid(7, i + 1);
    const purchaseDate = purchaseDaysAgo !== null ? addDays(today, -purchaseDaysAgo) : null;
    const soldDate = soldDaysAgo !== null ? addDays(today, -soldDaysAgo) : null;
    const sold = status === "vendu" || status === "livre";

    vehicles.push({
      id,
      company_id: C,
      reference: `VO-${String(i + 1).padStart(4, "0")}`,
      status,
      status_changed_at: ts(soldDate ?? addDays(today, -(purchaseDaysAgo ?? int(1, 6)) + int(0, 3))),
      make,
      model,
      version,
      vin: `VF${int(1, 9)}${Array.from({ length: 14 }, () => pick([..."ABCDEFGHJKLMNPRSTUVWXYZ0123456789"])).join("")}`,
      plate: plate(),
      year,
      mileage: int(18, 145) * 1000 + int(0, 999),
      energy,
      gearbox,
      color: pick(COLORS),
      purchase_date: purchaseDate ? isoDate(purchaseDate) : null,
      purchase_price: status === "repere" ? null : purchase,
      supplier_id: rand() < 0.4 ? suppliers[3].id : null,
      vat_regime: "marge",
      target_sale_price: sale,
      sold_price: sold ? Math.round((sale * between(0.95, 1)) / 50) * 50 : null,
      sold_at: soldDate ? isoDate(soldDate) : null,
      // Acheteurs : surtout des particuliers de passage ; deux clients suivis dans le CRM
      buyer_client_id: sold && i % 5 === 0 ? clients[6 + ((i / 5) % 2)].id : null,
      created_at: ts(addDays(purchaseDate ?? today, -int(2, 10))),
      first_registration: `${year}-${String(int(1, 12)).padStart(2, "0")}-15`,
      doors: model.includes("500") || model.includes("Cooper") ? 3 : 5,
      seats: 5,
      fiscal_power: int(4, 8),
      power_hp: int(70, 160),
      options: OPTION_SETS[i % OPTION_SETS.length],
      source: pick(["Particulier", "Enchères", "Reprise client", "Marchand"]),
      spotted_at: purchaseDate ? isoDate(addDays(purchaseDate, -int(3, 12))) : isoDate(addDays(today, -int(1, 6))),
      delivered_at: status === "livre" && soldDate ? isoDate(addDays(soldDate, int(2, 6))) : null,
      ad_title: null,
      ad_text: null,
      ad_generated_at: null,
      notes: null,
    });

    // Frais : rien pour un véhicule seulement repéré ; davantage au fil de la préparation
    if (status !== "repere" && purchaseDate) {
      const n = status === "achete" ? 1 : int(2, 5);
      const used = new Set<number>();
      for (let k = 0; k < n; k++) {
        let t = int(0, COST_TEMPLATES.length - 1);
        while (used.has(t)) t = (t + 1) % COST_TEMPLATES.length;
        used.add(t);
        const [category, label, min, max, supplierIdx] = COST_TEMPLATES[t];
        vehicleCosts.push({
          id: uid(8, vehicleCosts.length + 1),
          vehicle_id: id,
          category,
          label,
          amount_ht: Math.round(between(min, max)),
          supplier_id: supplierIdx !== null ? suppliers[supplierIdx].id : null,
          cost_date: isoDate(addDays(purchaseDate, int(1, 10))),
        });
      }
    }
  };

  stockPlan.forEach(([status, days], i) => addVehicle(i, status, days, null));
  soldPlan.forEach(([soldAgo, stockDays], i) =>
    addVehicle(stockPlan.length + i, soldAgo > 30 ? "livre" : "vendu", soldAgo + stockDays, soldAgo),
  );

  // --- Missions ---------------------------------------------------------------
  const ROUTES: [CityKey, CityKey][] = [
    ["lyon", "marseille"], ["paris", "lille"], ["nantes", "rennes"], ["bordeaux", "toulouse"],
    ["lyon", "grenoble"], ["marseille", "nice"], ["lyon", "paris"], ["dijon", "strasbourg"],
    ["saintEtienne", "lyon"], ["clermont", "lyon"], ["montpellier", "marseille"], ["annecy", "lyon"],
    ["lille", "paris"], ["toulouse", "montpellier"], ["grenoble", "annecy"], ["lyon", "dijon"],
    ["rennes", "nantes"], ["paris", "lyon"], ["nice", "marseille"], ["lyon", "clermont"],
  ];
  // [statut, décalage en jours de l'enlèvement, urgent]
  const MISSION_PLAN: [Mission["status"], number, boolean][] = [
    ["en_transit", 0, false], ["en_transit", -1, true], ["en_transit", 0, false],
    ["enlevee", 0, false], ["enlevee", 0, true],
    ["planifiee", 0, false], ["planifiee", 1, false], ["planifiee", 2, false], ["planifiee", -2, false],
    ["confirmee", 3, false], ["confirmee", 5, true],
    ["devis", 7, false], ["devis", 10, false],
    ["livree", -1, false], ["livree", -2, false], ["livree", -3, false],
    ["facturee", -6, false], ["facturee", -9, false], ["facturee", -12, false], ["facturee", -15, false],
  ];
  const VEHICLE_NAMES = ["Renault Clio", "Peugeot 208", "Citroën C3", "Volkswagen Polo", "Toyota Yaris", "Dacia Duster", "Renault Kangoo", "Peugeot Partner", "Ford Transit", "Fiat Ducato"];
  const RATES: Record<Mission["transport_type"], [number, number, number]> = {
    plateau: [60, 1.1, 120],
    porte_voitures: [80, 0.85, 150],
    chauffeur: [40, 0.65, 90],
  };

  const missions: Mission[] = [];
  const missionVehicles: MissionVehicle[] = [];
  const startNumber = 105;

  MISSION_PLAN.forEach(([status, dayOffset, urgent], i) => {
    const [from, to] = ROUTES[i];
    const A = CITIES[from];
    const B = CITIES[to];
    const km = distanceKm(from, to);
    const type: Mission["transport_type"] = i % 5 === 0 ? "plateau" : i % 4 === 0 ? "chauffeur" : "porte_voitures";
    const count = type === "porte_voitures" ? int(1, 4) : 1;
    const [base, perKm, min] = RATES[type];
    let price = Math.max(min, base + perKm * km) * (1 + (count - 1) * 0.85);
    if (urgent) price *= 1.25;
    price = Math.round(price / 5) * 5;

    const pickupDay = addDays(today, dayOffset);
    const hours = Math.max(2, Math.round(km / 70) + 1);
    const active = ["confirmee", "planifiee", "enlevee", "en_transit"].includes(status);
    // Seules les missions prévues dans le passé (#106, #113) restent en retard.
    let pickupAt = at(pickupDay, 7 + (i % 4) * 2, i % 2 ? 30 : 0);
    let deliveryAt = new Date(new Date(pickupAt).getTime() + hours * 3_600_000).toISOString();
    if (active && dayOffset === 0) {
      // Missions du jour : enlèvement ce matin (ou bientôt), livraison à venir.
      const started = status === "enlevee" || status === "en_transit";
      pickupAt = new Date(today.getTime() + (started ? -int(1, 4) : int(1, 3)) * 3_600_000).toISOString();
      deliveryAt = new Date(Math.max(new Date(pickupAt).getTime() + hours * 3_600_000, today.getTime() + int(2, 5) * 3_600_000)).toISOString();
    }
    const started = ["enlevee", "en_transit", "livree", "facturee"].includes(status);
    const done = ["livree", "facturee"].includes(status);
    const assigned = !["devis", "confirmee"].includes(status) || i === 9;
    // #110 (planifiée aujourd’hui) est confiée au chauffeur de démo pour montrer tout le parcours.
    const driver = assigned ? drivers[i === 5 ? 0 : i % 3] : null;
    const truck = assigned && type !== "chauffeur" ? (type === "plateau" ? trucks[1] : trucks[i % 2 === 0 ? 0 : 2]) : null;

    // Position en direct : entre le départ et l'arrivée pour les missions en cours
    let currentLat: number | null = null;
    let currentLng: number | null = null;
    if (status === "en_transit" || status === "enlevee") {
      const t = status === "enlevee" ? 0.08 : 0.35 + rand() * 0.4;
      currentLat = A.lat + (B.lat - A.lat) * t;
      currentLng = A.lng + (B.lng - A.lng) * t;
    }

    const plannedDelivery = deliveryAt;

    const id = uid(9, i + 1);
    const client = weightedClient();
    missions.push({
      id,
      company_id: C,
      number: startNumber + i,
      status,
      status_changed_at: done ? new Date(new Date(deliveryAt).getTime() + 3_600_000).toISOString() : ts(addDays(pickupDay, -1)),
      client_id: client.id,
      vehicle_stock_id: i === 2 ? vehicles[3].id : null,
      transport_type: type,
      is_urgent: urgent,
      pickup_address: `${A.street}, ${A.cp} ${A.name}`,
      pickup_city: A.name,
      pickup_lat: A.lat,
      pickup_lng: A.lng,
      pickup_contact: client.display_name,
      pickup_phone: client.phone,
      delivery_address: `${B.street}, ${B.cp} ${B.name}`,
      delivery_city: B.name,
      delivery_lat: B.lat,
      delivery_lng: B.lng,
      delivery_contact: null,
      delivery_phone: null,
      planned_pickup_at: pickupAt,
      planned_delivery_at: plannedDelivery,
      picked_up_at: started ? pickupAt : null,
      delivered_at: done ? deliveryAt : null,
      driver_id: driver?.id ?? null,
      truck_id: truck?.id ?? null,
      distance_km: km,
      price_ht: price,
      current_lat: currentLat,
      current_lng: currentLng,
      tracking_token: uid(10, i + 1),
      created_at: ts(addDays(pickupDay, -int(2, 9))),
    });
    for (let v = 0; v < count; v++) {
      const [make, ...model] = pick(VEHICLE_NAMES).split(" ");
      missionVehicles.push({
        id: uid(11, missionVehicles.length + 1),
        mission_id: id,
        make,
        model: model.join(" "),
        plate: plate(),
        is_rolling: rand() > 0.1,
      });
    }
  });

  // --- Factures (12 mois) -----------------------------------------------------
  const invoices: Invoice[] = [];
  const seqByYear = new Map<number, number>();
  const nextNumber = (d: Date) => {
    const y = d.getUTCFullYear();
    const n = (seqByYear.get(y) ?? 0) + 1;
    seqByYear.set(y, n);
    return `F-${y}-${String(n).padStart(4, "0")}`;
  };
  const payDate = (issue: Date, delay: number, kind: Invoice["kind"]) =>
    kind === "vente_vo" ? isoDate(issue) : isoDate(new Date(Math.min(addDays(issue, delay).getTime(), today.getTime())));
  const pushInvoice = (
    kind: Invoice["kind"],
    issue: Date,
    ht: number,
    clientId: string | null,
    extra: Partial<Invoice> = {},
  ) => {
    const vat = kind === "vente_vo" ? 0 : round2(ht * 0.2);
    const due = addDays(issue, 30);
    const ageDays = Math.round((today.getTime() - issue.getTime()) / DAY);
    // Factures échues payées, récentes envoyées (les retards sont posés plus bas).
    // Ventes VO : réglées comptant à la livraison.
    const status: Invoice["status"] = kind === "vente_vo" || ageDays > 30 ? "payee" : "envoyee";
    const ttc = round2(ht + vat);
    invoices.push({
      id: uid(12, invoices.length + 1),
      company_id: C,
      number: null,
      kind,
      status,
      vat_regime: kind === "vente_vo" ? "marge" : "normal",
      client_id: clientId,
      mission_id: null,
      vehicle_id: null,
      issue_date: isoDate(issue),
      due_date: isoDate(due),
      total_ht: round2(ht),
      total_vat: vat,
      total_ttc: ttc,
      amount_paid: status === "payee" ? ttc : 0,
      // Jamais dans le futur ; vente VO réglée à la livraison (même nombre de tirages aléatoires)
      paid_at: status === "payee" ? payDate(issue, int(8, 40), kind) : null,
      ...extra,
    });
  };

  // Historique transport : croissance progressive + saisonnalité
  for (let m = 11; m >= 0; m--) {
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, 1));
    const daysInMonth = m === 0 ? today.getUTCDate() : new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
    const season = 1 + 0.12 * Math.sin(((monthStart.getUTCMonth() + 2) / 12) * 2 * Math.PI);
    const target = (31_000 + (11 - m) * 1_500) * season * (daysInMonth / 30);
    let total = 0;
    while (total < target) {
      const ht = Math.round(between(380, 2600) / 5) * 5;
      total += ht;
      const day = int(1, daysInMonth);
      pushInvoice("transport", new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), day)), ht, weightedClient().id);
    }
  }
  // Factures des missions facturées (liées)
  missions
    .filter((m) => m.status === "facturee")
    .forEach((m) => pushInvoice("transport", new Date(m.delivered_at!), m.price_ht!, m.client_id, { mission_id: m.id }));

  // Ventes VO : véhicules vendus + ventes plus anciennes (avant la période du stock)
  vehicles
    .filter((v) => v.sold_at)
    .forEach((v) =>
      pushInvoice("vente_vo", new Date(v.sold_at!), v.sold_price!, v.buyer_client_id, { vehicle_id: v.id }),
    );
  // Ventes plus anciennes à des particuliers non suivis dans le CRM (client_id nul)
  for (let m = 11; m >= 1; m--) {
    const n = m >= 5 ? int(3, 5) : int(1, 2);
    for (let k = 0; k < n; k++) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - m, int(1, 28)));
      pushInvoice("vente_vo", d, Math.round(between(8500, 26000) / 100) * 100, null);
    }
  }

  // Numérotation chronologique (sans trou)
  invoices.sort((a, b) => a.issue_date.localeCompare(b.issue_date));
  invoices.forEach((inv) => (inv.number = nextNumber(new Date(inv.issue_date))));
  // Quatre factures de transport impayées (échues depuis 8 à 40 jours)
  const ageOf = (i: Invoice) => Math.round((today.getTime() - new Date(i.issue_date).getTime()) / DAY);
  [38, 47, 55, 70].forEach((target) => {
    const inv = invoices
      .filter((i) => i.kind === "transport" && i.status === "payee")
      .sort((a, b) => Math.abs(ageOf(a) - target) - Math.abs(ageOf(b) - target))[0];
    if (inv) Object.assign(inv, { status: "en_retard", amount_paid: 0, paid_at: null });
  });

  // --- Lignes de facture, paiements, devis (sans tirage aléatoire : n'altère pas le reste) ---
  const invoiceLines: InvoiceLine[] = [];
  const payments: Payment[] = [];
  const TRANSPORT_LABELS = ["Transport de véhicule par porte-voitures", "Convoyage de véhicule", "Transport sur plateau", "Transport de véhicules de flotte"];
  invoices.forEach((inv, i) => {
    inv.created_at = `${inv.issue_date}T09:00:00.000Z`;
    inv.sent_at = `${inv.issue_date}T10:00:00.000Z`;
    const mission = inv.mission_id ? missions.find((m) => m.id === inv.mission_id) : null;
    const vehicle = inv.vehicle_id ? vehicles.find((v) => v.id === inv.vehicle_id) : null;
    const label =
      inv.kind === "vente_vo"
        ? vehicle
          ? `Véhicule d'occasion ${vehicle.make} ${vehicle.model} — ${vehicle.plate}`
          : "Véhicule d'occasion"
        : mission
          ? `Transport mission #${mission.number} — ${mission.pickup_city} → ${mission.delivery_city}`
          : TRANSPORT_LABELS[i % TRANSPORT_LABELS.length];
    invoiceLines.push({
      id: uid(16, i + 1),
      invoice_id: inv.id,
      position: 0,
      label,
      description: null,
      quantity: 1,
      unit_price_ht: inv.total_ht,
      vat_rate: inv.kind === "vente_vo" ? 0 : 20,
      total_ht: inv.total_ht,
    });
    if (inv.status === "payee" && inv.paid_at) {
      payments.push({
        id: uid(17, payments.length + 1),
        invoice_id: inv.id,
        amount: inv.total_ttc,
        method: inv.kind === "vente_vo" ? "virement" : i % 3 === 0 ? "cheque" : "virement",
        paid_at: inv.paid_at,
        reference: null,
      });
    }
  });

  // --- Fil d'activité ---------------------------------------------------------
  const activity: ActivityItem[] = [];
  const pushActivity = (minutesAgo: number, item: Omit<ActivityItem, "id" | "created_at">) =>
    activity.push({
      id: uid(13, activity.length + 1),
      created_at: new Date(today.getTime() - minutesAgo * 60_000).toISOString(),
      ...item,
    });
  const mBy = (status: Mission["status"]) => missions.filter((m) => m.status === status);
  const soldRecent = vehicles.filter((v) => v.status === "vendu").sort((a, b) => b.sold_at!.localeCompare(a.sold_at!));
  const costsOf = (id: string) => vehicleCosts.filter((c) => c.vehicle_id === id).reduce((s, c) => s + c.amount_ht, 0);

  pushActivity(4, { type: "mission_status", entity_type: "mission", entity_id: mBy("en_transit")[0].id, title: `Mission #${mBy("en_transit")[0].number} en transit`, amount: null, tone: "transport" });
  pushActivity(18, { type: "mission_status", entity_type: "mission", entity_id: mBy("livree")[0].id, title: `Mission #${mBy("livree")[0].number} livrée`, amount: mBy("livree")[0].price_ht, tone: "success" });
  pushActivity(47, { type: "vehicle_status", entity_type: "vehicle", entity_id: soldRecent[0].id, title: `${soldRecent[0].make} ${soldRecent[0].model} vendue`, amount: soldRecent[0].sold_price! - soldRecent[0].purchase_price! - costsOf(soldRecent[0].id), tone: "success" });
  pushActivity(95, { type: "mission_status", entity_type: "mission", entity_id: mBy("enlevee")[0].id, title: `Mission #${mBy("enlevee")[0].number} enlevée`, amount: null, tone: "transport" });
  pushActivity(160, { type: "invoice_paid", entity_type: "invoice", entity_id: invoices[invoices.length - 40].id, title: `Facture ${invoices[invoices.length - 40].number} réglée`, amount: invoices[invoices.length - 40].total_ttc, tone: "success" });
  pushActivity(240, { type: "vehicle_status", entity_type: "vehicle", entity_id: vehicles[8].id, title: `${vehicles[8].make} ${vehicles[8].model} → en vente`, amount: null, tone: "vo" });
  pushActivity(390, { type: "mission_status", entity_type: "mission", entity_id: mBy("confirmee")[0].id, title: `Mission #${mBy("confirmee")[0].number} confirmée`, amount: null, tone: "transport" });
  pushActivity(620, { type: "vehicle_status", entity_type: "vehicle", entity_id: vehicles[2].id, title: `${vehicles[2].make} ${vehicles[2].model} achetée`, amount: null, tone: "vo" });
  pushActivity(1300, { type: "mission_status", entity_type: "mission", entity_id: mBy("livree")[1].id, title: `Mission #${mBy("livree")[1].number} livrée`, amount: mBy("livree")[1].price_ht, tone: "success" });
  pushActivity(1500, { type: "vehicle_status", entity_type: "vehicle", entity_id: soldRecent[1].id, title: `${soldRecent[1].make} ${soldRecent[1].model} vendue`, amount: soldRecent[1].sold_price! - soldRecent[1].purchase_price! - costsOf(soldRecent[1].id), tone: "success" });
  pushActivity(2100, { type: "mission_status", entity_type: "mission", entity_id: mBy("annulee")[0]?.id ?? mBy("devis")[0].id, title: `Nouvelle demande de devis Lyon → Dijon`, amount: null, tone: "neutral" });

  // --- Grille tarifaire (identique aux valeurs par défaut de la migration) -----
  const pricingRules: PricingRule[] = [
    { transport_type: "porte_voitures", label: "Porte-voitures", base_price: 80, price_per_km: 0.85, min_price: 150, extra_vehicle_discount_pct: 15, urgency_multiplier: 1.25, non_rolling_surcharge: 40, is_active: true },
    { transport_type: "plateau", label: "Plateau (1 véhicule)", base_price: 60, price_per_km: 1.1, min_price: 120, extra_vehicle_discount_pct: 0, urgency_multiplier: 1.3, non_rolling_surcharge: 50, is_active: true },
    { transport_type: "chauffeur", label: "Convoyage par chauffeur", base_price: 40, price_per_km: 0.65, min_price: 90, extra_vehicle_discount_pct: 0, urgency_multiplier: 1.3, non_rolling_surcharge: 0, is_active: true },
  ];

  // --- Demandes de transport ---------------------------------------------------
  const REQ: [RequestStatus, "public" | "interne", CityKey, CityKey, number, TransportRequest["transport_type"], number, boolean, string | null, string][] = [
    ["nouvelle", "public", "lyon", "dijon", 0.1, "porte_voitures", 2, false, null, "Bastien Morel|bastien.morel@example.com|06 45 12 78 90|Auto Morel"],
    ["nouvelle", "public", "grenoble", "nice", 0.4, "plateau", 1, true, null, "Élodie Martin|elodie.martin@example.com|07 12 34 56 78|"],
    ["nouvelle", "interne", "paris", "rennes", 1, "porte_voitures", 4, false, clients[1].id, ""],
    ["devis_envoye", "public", "toulouse", "bordeaux", 2, "chauffeur", 1, false, null, "Yanis Haddad|yanis.h@example.com|06 98 76 54 32|"],
    ["devis_envoye", "interne", "marseille", "lyon", 3, "porte_voitures", 6, false, clients[3].id, ""],
    ["acceptee", "interne", "nantes", "paris", 5, "porte_voitures", 3, false, clients[2].id, ""],
    ["refusee", "public", "strasbourg", "lille", 9, "plateau", 1, false, null, "Chloé Weber|chloe.weber@example.com|06 22 11 33 44|"],
  ];
  const requests: TransportRequest[] = REQ.map(([status, source, from, to, daysAgo, type, count, urgent, clientId, contact], i) => {
    const A = CITIES[from];
    const B = CITIES[to];
    const [name, email, phone, company] = contact ? contact.split("|") : [null, null, null, null];
    const km = distanceKm(from, to);
    const [base, perKm, min] = RATES[type];
    let price = Math.max(min, base + perKm * km) * (1 + (count - 1) * 0.85);
    if (urgent) price *= 1.3;
    return {
      id: uid(14, i + 1),
      company_id: C,
      source,
      status,
      client_id: clientId,
      contact_name: name || null,
      contact_company: company || null,
      contact_email: email || null,
      contact_phone: phone || null,
      pickup_address: `${A.street}, ${A.cp} ${A.name}`,
      pickup_lat: A.lat,
      pickup_lng: A.lng,
      delivery_address: `${B.street}, ${B.cp} ${B.name}`,
      delivery_lat: B.lat,
      delivery_lng: B.lng,
      desired_date: isoDate(addDays(today, int(3, 14))),
      transport_type: type,
      vehicles_count: count,
      vehicles_description: count > 1 ? `${count} véhicules de flotte (citadines)` : pick(VEHICLE_NAMES),
      is_urgent: urgent,
      non_rolling: false,
      distance_km: km,
      duration_min: Math.round((km / 75) * 60),
      computed_price_ht: Math.round(price / 5) * 5,
      notes: null,
      created_at: new Date(today.getTime() - daysAgo * DAY - int(1, 8) * 3_600_000).toISOString(),
    };
  });

  // --- Absences ----------------------------------------------------------------
  const absences: DriverAbsence[] = [
    { id: uid(15, 1), driver_id: drivers[2].id, start_date: isoDate(addDays(today, 3)), end_date: isoDate(addDays(today, 7)), reason: "conges" },
  ];

  // Missions livrées : facture brouillon créée à la livraison (comme le trigger SQL)
  missions
    .filter((m) => m.status === "livree" && m.price_ht !== null)
    .forEach((m, i) => {
      const id = uid(20, i + 1);
      const ht = m.price_ht!;
      const vat = round2(ht * 0.2);
      const issue = (m.delivered_at ?? today.toISOString()).slice(0, 10);
      invoices.push({
        id,
        company_id: C,
        number: null,
        kind: "transport",
        status: "brouillon",
        vat_regime: "normal",
        client_id: m.client_id,
        mission_id: m.id,
        vehicle_id: null,
        issue_date: issue,
        due_date: isoDate(addDays(new Date(issue), 30)),
        total_ht: ht,
        total_vat: vat,
        total_ttc: round2(ht + vat),
        amount_paid: 0,
        paid_at: null,
        notes: "Facture générée automatiquement à la livraison.",
        created_at: m.delivered_at ?? today.toISOString(),
      });
      invoiceLines.push({
        id: uid(21, i + 1),
        invoice_id: id,
        position: 0,
        label: `Transport mission #${m.number} — ${m.pickup_city} → ${m.delivery_city}`,
        description: null,
        quantity: 1,
        unit_price_ht: ht,
        vat_rate: 20,
        total_ht: ht,
      });
    });

  const quotes: Quote[] = [];
  const quoteLines: QuoteLine[] = [];
  let quoteSeq = 0;
  requests
    .filter((r) => ["devis_envoye", "acceptee", "refusee", "nouvelle"].includes(r.status))
    .slice(0, 6)
    .forEach((r, i) => {
      const status: Quote["status"] =
        r.status === "acceptee" ? "accepte" : r.status === "refusee" ? "refuse" : r.status === "devis_envoye" ? "envoye" : "brouillon";
      const issue = r.created_at.slice(0, 10);
      const ht = r.computed_price_ht ?? 0;
      const vat = round2(ht * 0.2);
      const id = uid(18, i + 1);
      quotes.push({
        id,
        company_id: C,
        number: status === "brouillon" ? null : `D-${issue.slice(0, 4)}-${String(++quoteSeq).padStart(4, "0")}`,
        status,
        client_id: r.client_id,
        request_id: r.id,
        mission_id: null,
        issue_date: issue,
        valid_until: isoDate(addDays(new Date(issue), 30)),
        total_ht: ht,
        total_vat: vat,
        total_ttc: round2(ht + vat),
        notes: r.client_id ? null : [r.contact_name, r.contact_company, r.contact_email].filter(Boolean).join(" · "),
        sent_at: status === "brouillon" ? null : r.created_at,
        accepted_at: status === "accepte" ? r.created_at : null,
        created_at: r.created_at,
      });
      const city = (a: string) => a.match(/\d{5}\s+(.+)$/)?.[1] ?? a;
      quoteLines.push({
        id: uid(19, i + 1),
        quote_id: id,
        position: 0,
        label: `Transport ${city(r.pickup_address)} → ${city(r.delivery_address)} (${r.vehicles_count} véhicule${r.vehicles_count > 1 ? "s" : ""})`,
        description: r.vehicles_description,
        quantity: 1,
        unit_price_ht: ht,
        vat_rate: 20,
        total_ht: ht,
      });
    });

  // --- Automatisations et journal (déterministe, sans tirage aléatoire) -------
  const INACTIVE = new Set(["document_ocr", "weekly_report"]);
  const automations: AutomationRow[] = AUTOMATION_CATALOG.map((c, i) => ({
    id: uid(22, i + 1),
    key: c.key,
    name: c.name,
    description: c.description,
    trigger_label: c.trigger,
    category: c.category,
    webhook_url: null,
    is_active: !INACTIVE.has(c.key),
    config:
      c.key === "quote_reminder" ? { days: [3, 7] }
      : c.key === "invoice_reminder" ? { days: [7, 15, 30] }
      : c.key === "document_expiring" ? { days: [30, 7] }
      : c.key === "stock_dormant" ? { days: 60 }
      : {},
    last_run_at: null,
    last_status: null,
    run_count: 0,
    error_count: 0,
  }));
  const automationLogs: AutomationLog[] = [];
  const RUNS: Record<string, number> = {
    quote_created: 9, quote_reminder: 6, mission_confirmed: 14, mission_status_changed: 38, mission_delivered: 21,
    invoice_reminder: 8, document_expiring: 5, stock_dormant: 4, vehicle_for_sale: 7,
  };
  automations.forEach((a, ai) => {
    const runs = RUNS[a.key] ?? 0;
    for (let k = 0; k < runs; k++) {
      // Réparties sur 14 jours, la plus récente en premier
      const minutesAgo = Math.round(((k + 1) * 14 * 24 * 60) / (runs + 1)) + ai * 7;
      const error = (a.key === "mission_confirmed" && (k === 0 || k === 5)) || (a.key === "invoice_reminder" && k === 2);
      const created = new Date(today.getTime() - minutesAgo * 60_000).toISOString();
      automationLogs.push({
        id: uid(23, automationLogs.length + 1),
        automation_id: a.id,
        status: error ? "error" : "success",
        source: AUTOMATION_CATALOG[ai].scheduled ? "cron" : "app",
        entity_type: a.key.startsWith("mission") ? "mission" : a.key.startsWith("invoice") ? "invoice" : a.key.startsWith("quote") ? "quote" : null,
        entity_id: null,
        payload: { event: a.key, data: AUTOMATION_CATALOG[ai].example },
        response: error ? { message: a.key === "mission_confirmed" ? "SMS : numéro du destinataire invalide" : "Timeout du serveur SMTP" } : { ok: true },
        http_status: error ? (a.key === "mission_confirmed" ? 422 : 504) : 200,
        duration_ms: 180 + ((k * 137 + ai * 61) % 900),
        error: error ? (a.key === "mission_confirmed" ? "HTTP 422" : "HTTP 504") : null,
        created_at: created,
      });
    }
    const mine = automationLogs.filter((l) => l.automation_id === a.id);
    if (mine.length) {
      a.last_run_at = mine[0].created_at;
      a.last_status = mine[0].status;
      a.run_count = mine.length;
      a.error_count = mine.filter((l) => l.status === "error").length;
    }
  });


  // --- Journal des trajets et tickets carburant -------------------------------
  // Deux mois de trajets pour Elodie, Andy et Kevin ; tickets rattachés à chaque trajet.
  const trips: Trip[] = [];
  const fuelTickets: FuelTicket[] = [];
  const tripRand = rng(20261203);
  const tPick = <T,>(arr: readonly T[]) => arr[Math.floor(tripRand() * arr.length)];
  const tBetween = (min: number, max: number) => min + tripRand() * (max - min);
  const TRIP_VEHICLES: [string, string, "GAZOLE" | "SP95-E10"][] = [
    ["GH-482-TR", "Renault Master III L2H2 dCi 135 Grand Confort", "GAZOLE"],
    ["FT-219-KL", "Peugeot Boxer L3H2 2.2 BlueHDi 140", "GAZOLE"],
    ["EZ-731-AB", "Citroën Berlingo Van M 1.5 BlueHDi 100", "GAZOLE"],
    ["HB-055-PX", "Ford Transit Custom 2.0 EcoBlue 130 L1H1", "GAZOLE"],
    ["GK-608-MD", "Peugeot 308 SW 1.5 BlueHDi 130 Allure", "GAZOLE"],
    ["FV-947-CN", "Volkswagen Golf 8 2.0 TDI 150 Life", "GAZOLE"],
    ["HA-312-RS", "Renault Clio V TCe 90 Evolution", "SP95-E10"],
    ["GD-774-JE", "Toyota Yaris Hybride 116h Design", "SP95-E10"],
  ];
  const STATIONS = ["Station du Rhône - Lyon 7", "Relais A7 - Vienne", "Alpes Service - Grenoble", "Station des Dombes - Villars", "Relais Saône - Mâcon", "Station Provence - Orange", "Relais du Lac - Annecy", "Station Forez - Saint-Étienne"];
  const TRIP_PLACES: CityKey[] = ["lyon", "grenoble", "saintEtienne", "annecy", "dijon", "clermont", "marseille", "montpellier", "nice"];
  const crew: { driver: Driver; vehicles: number[]; activity: number }[] = [
    { driver: drivers[0], vehicles: [0, 2, 4, 6], activity: 0.85 },
    { driver: drivers[1], vehicles: [1, 3, 5, 7], activity: 0.8 },
    { driver: drivers[2], vehicles: [4, 5], activity: 0.25 },
  ];
  const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  let tripN = 0;
  for (let d = monthStart; d.getTime() <= today.getTime(); d = addDays(d, 1)) {
    const isToday = isoDate(d) === isoDate(today);
    if (d.getUTCDay() === 0 && !isToday) continue; // dimanche
    crew.forEach((c, ci) => {
      const forced = isToday && ci < 2; // Elodie et Andy roulent aujourd'hui
      if (!forced && tripRand() > c.activity) return;
      const count = forced ? 1 : tripRand() < 0.3 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const from: CityKey = k === 0 ? "lyon" : tPick(TRIP_PLACES);
        let to: CityKey = tPick(TRIP_PLACES);
        if (to === from) to = from === "lyon" ? "grenoble" : "lyon";
        const km = distanceKm(from, to);
        const [plate, model, fuel] = TRIP_VEHICLES[tPick(c.vehicles)];
        const id = uid(30, ++tripN);
        const twoDays = km > 380 && !isToday;
        const end = twoDays ? addDays(d, 1) : null;
        trips.push({
          id,
          company_id: C,
          driver_id: c.driver.id,
          start_date: isoDate(d),
          end_date: end && end.getTime() <= today.getTime() ? isoDate(end) : null,
          departure: `${CITIES[from].street}, ${CITIES[from].cp} ${CITIES[from].name}`,
          destination: `${CITIES[to].street}, ${CITIES[to].cp} ${CITIES[to].name}`,
          vehicle_plate: plate,
          vehicle_model: model,
          km,
          notes: null,
          created_by: c.driver.profile_id,
          created_at: at(d, 19, 10),
          completed_at: at(d, 19, 10),
        });
        // Nombre de pleins selon la distance (aller simple + retour éventuel)
        const n = isToday && ci === 1 ? 0 : km > 450 ? 3 : km > 250 ? 2 : km > 90 ? 1 : tripRand() < 0.4 ? 1 : 0;
        for (let t = 0; t < n; t++) {
          const liters = round2(tBetween(28, 68));
          const price = tBetween(fuel === "GAZOLE" ? 1.66 : 1.74, fuel === "GAZOLE" ? 1.82 : 1.9);
          const tid = uid(31, fuelTickets.length + 1);
          fuelTickets.push({
            id: tid,
            company_id: C,
            trip_id: id,
            driver_id: c.driver.id,
            ticket_date: t === n - 1 && end && end.getTime() <= today.getTime() ? isoDate(end) : isoDate(d),
            amount_ttc: round2(liters * price),
            liters,
            station: tPick(STATIONS),
            fuel_type: fuel === "GAZOLE" ? "Gazole" : "SP95-E10",
            image_path: `demo:receipt:${fuelTickets.length + 1}`,
            ocr_status: null,
            ocr_amount: null,
            created_at: at(d, 12 + t * 3, 20),
          });
        }
      }
    });
  }

  // Trajets pré-ajoutés par Kevin, à compléter par le conducteur (véhicule, km, tickets).
  const planned: [number, number, CityKey, CityKey][] = [
    [0, 0, "lyon", "dijon"],
    [1, 1, "lyon", "annecy"],
  ];
  for (const [di, offset, from, to] of planned) {
    trips.push({
      id: uid(30, ++tripN),
      company_id: C,
      driver_id: drivers[di].id,
      start_date: isoDate(addDays(today, offset)),
      end_date: null,
      departure: `${CITIES[from].street}, ${CITIES[from].cp} ${CITIES[from].name}`,
      destination: `${CITIES[to].street}, ${CITIES[to].cp} ${CITIES[to].name}`,
      vehicle_plate: "",
      vehicle_model: "",
      km: null,
      notes: "Prévu par Kevin",
      created_by: DEMO_ADMIN_ID,
      created_at: at(today, 7, 30),
      completed_at: null,
    });
  }

  return { trips, fuelTickets, automations, automationLogs, company, pricingRules, requests, absences, vehiclePhotos: [], documents: [], deliveryReports: [], invoiceLines, payments, quotes, quoteLines, profiles, clients, suppliers, drivers, trucks, missions, missionVehicles, vehicles, vehicleCosts, invoices, activity };
}
