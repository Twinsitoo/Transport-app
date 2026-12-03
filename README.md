# Ares Motors — Trajets & carburant

Application de gestion pour une entreprise de **transport de véhicules** (porte-voitures, plateau, convoyage par chauffeur) et d'**achat-revente de véhicules d'occasion**, avec un tableau de bord en glassmorphism et des automatisations n8n.

> Projet en cours de construction, module par module. Ce README sera complété à la fin (installation Supabase, déploiement Vercel, webhooks n8n et formats de payload).

## Stack

- Next.js 16 (App Router, Turbopack, Cache Components) + TypeScript
- Tailwind CSS 4 + shadcn/ui (Base UI) + Framer Motion + Lucide
- Supabase (Postgres, Auth, Storage, RLS, Realtime)
- n8n pour les automatisations, Vercel pour l'hébergement

## Démarrer en local

```bash
npm install
cp .env.example .env.local   # puis renseigner les variables
npm run dev
```

L'application est disponible sur http://localhost:3000 (redirection vers `/dashboard`).

### Mode démo

Tant que `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` ne sont pas renseignées,
l'application tourne en **mode démo** :

- pas de connexion, utilisateur administrateur simulé ;
- données d'exemple réalistes générées à la volée (`src/lib/demo/dataset.ts`) : 8 clients,
  5 fournisseurs, 3 chauffeurs, 3 porteurs, 20 missions, 25 véhicules (15 en stock, 10 vendus),
  12 mois de factures — dates relatives au jour courant ;
- le badge **Mode démo** (barre du haut) permet de visiter l'app en tant que **Kevin** (patron), **Elodie** ou **Andy** (conducteurs) ;
- deux mois de trajets et de tickets carburant générés (scans de tickets dessinés à la volée) ;
- rien n'est enregistré.

Le mode démo se désactive automatiquement dès que Supabase est configuré.

### Base de données

```bash
npm run db:check     # rejoue les migrations dans un Postgres embarqué + tests RLS
npx supabase db push --db-url "$SUPABASE_DB_URL"   # applique les migrations
npm run users:test   # crée les comptes de test (après création du compte admin)
```

## Avancement

| # | Module | Statut |
|---|--------|--------|
| 1 | Design system et layout | ✅ |
| 2 | Auth et rôles | ✅ (à brancher sur Supabase) |
| 3 | Dashboard | ✅ |
| 4 | Transport / convoyage | ✅ |
| 5 | Véhicules d'occasion | ✅ |
| 6 | Facturation | ✅ |
| 7 | Automatisations | ✅ |
| 8 | Paramètres | ✅ |
| 9 | Vue mobile chauffeur | ✅ |
| 10 | Journal des trajets et tickets carburant (demandes de Kevin) | ✅ |

> **Recentrage (module 10)** : le menu ne montre plus que le tableau de bord, les trajets & carburant et les paramètres.
> Les modules transport, VO et facturation restent dans le code (pages accessibles par leur adresse) mais sont masqués.

## Transport

| Page | Rôle |
|------|------|
| `/devis` | Formulaire **public** de demande de devis (lien partageable), prix affiché instantanément |
| `/transport/demandes` | Demandes reçues : filtres, statut, conversion en mission |
| `/transport/missions` | Missions en **kanban** (glisser-déposer), **calendrier** hebdomadaire ou **liste** filtrable |
| `/transport/missions/[id]` | Fiche mission : étapes, affectation chauffeur + porteur, carte, lien de suivi |
| `/suivi/[token]` | Suivi **public** pour le client (statut, livraison prévue, position), rafraîchi toutes les 30 s |

- **Prix** (`src/lib/pricing.ts`) : forfait + €/km, prix plancher, remise par véhicule supplémentaire,
  supplément non roulant, coefficient d'urgence, arrondi aux 5 €. Grille dans la table `pricing_rules`.
- **Distance** (`src/lib/geo.ts`) : géocodage par la Base Adresse Nationale (gratuit, sans clé) ;
  itinéraire routier par OpenRouteService si `OPENROUTESERVICE_API_KEY` est défini, sinon estimation.
- **Disponibilités** : un chauffeur est indisponible s'il est absent, déjà sur une mission qui chevauche
  le créneau, ou si un document (permis, FIMO/FCO, visite médicale, carte conducteur) est expiré à la date ;
  un porteur s'il est en maintenance, déjà pris, ou si son CT / assurance / chronotachygraphe est échu.
- **Règles de statut** : « Planifiée » et au-delà exigent un chauffeur (et un porteur, sauf convoyage) ;
  « Facturée » est posé uniquement par la facturation.
- **Automatisations** déclenchées : `quote_created`, `mission_status_changed`, `mission_confirmed`,
  `mission_delivered` (via `triggerAutomation`, désactivé en mode démo).

## Véhicules d'occasion

| Page | Rôle |
|------|------|
| `/vehicules` | Stock : indicateurs (valeur, marge potentielle, durée, dormants), grille ou liste, filtres |
| `/vehicules/nouveau` | Ajout d'un véhicule repéré ou acheté, marge prévisionnelle en direct |
| `/vehicules/[id]` | Fiche : cycle de vente, marge, frais, photos, annonce, documents, rapatriement |

- **Marge** (`src/lib/vo/pricing.ts`) : prix d'achat + frais = prix de revient ; marge brute et % ;
  TVA sur marge (art. 297 A CGI : marge × 20/120) ou régime normal.
- **Stock dormant** : au-delà de `companies.dormant_stock_days` (60 j par défaut). Baisse suggérée de
  3 % par tranche de 15 jours (max 12 %, jamais sous le prix de revient + 5 %), au plus une fois
  tous les 15 jours (`vehicles_stock.price_changed_at`).
- **Photos** : compressées dans le navigateur (1600 px, JPEG), envoyées dans le bucket public
  `vehicle-photos`, ordre modifiable par glisser-déposer, photo de couverture.
- **Documents** : bucket privé `documents`, liens signés valables 1 h.
- **Annonce** : le bouton « Générer l'annonce » appelle le webhook `N8N_WEBHOOK_VEHICLE_FOR_SALE`
  (réponse attendue `{ "title": "...", "text": "..." }`) ; sans réponse, un modèle local est utilisé.
- **Rapatriement** : crée une mission de transport (plateau) de l'adresse d'achat vers l'entreprise.

## Facturation

| Page | Rôle |
|------|------|
| `/facturation` | Indicateurs (facturé, encaissé, reste à encaisser, retards), factures et devis filtrables |
| `/facturation/factures/[id]` | Brouillon modifiable → émission (numéro définitif) → règlements partiels ou totaux |
| `/facturation/devis/[id]` | Brouillon → envoi (numéro) → accepté / refusé → facture |
| `/api/pdf/facture/[id]`, `/api/pdf/devis/[id]` | PDF (`?download=1` pour télécharger) |

- **Numérotation** : `F-AAAA-0001` / `D-AAAA-0001`, séquence sans trou par année, attribuée à
  l'émission (trigger `assign_document_number`). Une facture émise n'est plus modifiable ni supprimable.
- **Mentions légales** (PDF) : identité complète de l'émetteur (forme, capital, SIRET, RCS, APE, TVA),
  client (SIREN et TVA si renseignés), dates, échéance, ventilation de la TVA par taux, absence
  d'escompte, pénalités de retard, indemnité forfaitaire de 40 € (clients professionnels), IBAN,
  catégorie de l'opération (réforme de la facture électronique).
- **TVA sur marge** (ventes VO) : lignes à 0 %, aucune TVA apparente, mention « Régime particulier –
  Biens d'occasion (art. 297 A et 297 E du CGI) ». Le bouton « Préparer la facture de vente »
  de la fiche véhicule la pré-remplit.
- **Automatique** : une mission passée en « Livrée » crée sa facture brouillon (trigger
  `create_invoice_on_delivery`) ; l'émission passe la mission en « Facturée » et déclenche
  l'automatisation `mission_delivered` (envoi par n8n).
- **Rôles** : l'exploitant gère les factures transport, le commercial VO les ventes de véhicules.
- **Facture électronique** : les PDF ne sont pas encore au format Factur-X ; l'émission via une
  plateforme agréée (obligatoire pour les PME en septembre 2027) reste à brancher.

## Automatisations

- **Page** `/automatisations` (administrateur) : activation de chaque automatisation, URL du webhook,
  réglages (jours de relance, seuil), envoi d'un test, exemple de données et journal des exécutions.
- **Helper** `triggerAutomation(key, payload)` (`src/lib/automations/trigger.ts`) : vérifie que
  l'automatisation est active, appelle le webhook n8n, journalise le résultat. Une erreur n'interrompt
  jamais l'action métier.
- **Tâche quotidienne** `/api/cron` (Vercel Cron, 6 h UTC) : factures échues → « en retard » et relances
  J+7/15/30, relances de devis J+3/7, devis périmés, échéances J-30/J-7, stock dormant, rapport du lundi.
  Idempotente : une relance au plus par document et par jour, envois groupés une fois par jour.
  Bouton « Exécuter maintenant » dans la page.
- **Lecture IA** : l'ajout d'une carte grise ou d'une facture d'achat sur un véhicule déclenche
  `document_ocr` ; le retour de n8n complète uniquement les champs encore vides.
- Documentation régénérable : `npm run docs:webhooks`.

## Paramètres

Page `/parametres` (patron uniquement), en onglets (`?onglet=entreprise|webhooks|utilisateurs`) :

- **Entreprise** : raison sociale, forme juridique, SIRET (contrôle de Luhn), RCS, APE, TVA intracommunautaire, capital, coordonnées, logo (bucket `company-assets`, repris sur les devis et factures PDF).
- *(masqué depuis le module 10)* **Facturation** : IBAN (contrôle modulo 97), BIC, banque, délai de paiement, taux de pénalité, TVA par défaut, préfixes de numérotation, mentions légales libres, seuil de stock dormant.
- *(masqué depuis le module 10)* **Grille tarifaire** : les 3 formules (porte-voitures, plateau, convoyage) avec forfait, prix au km, plancher, coefficient urgence, remise véhicule supplémentaire, supplément non roulant, et un simulateur de prix en direct.
- **Webhooks n8n** : état des secrets (`N8N_WEBHOOK_SECRET`, `CRON_SECRET`), adresse de retour à copier, URL de chaque automatisation (vide = variable d'environnement `N8N_WEBHOOK_<CLÉ>`).
- **Utilisateurs** : invitation par email (Supabase Auth) en tant que **Patron** ou **Chauffeur** (la fiche conducteur est créée automatiquement si besoin), changement de rôle, désactivation (connexion bloquée), lien compte chauffeur ↔ fiche chauffeur. Impossible de modifier son propre rôle ou de retirer le dernier administrateur.

Chaque utilisateur gère son nom et son téléphone dans `/compte` (menu utilisateur → Mon compte).

## Trajets & carburant

Demandes de Kevin (patron) : noter les missions de chaque personne au quotidien, scanner les tickets carburant en PDF propres, ne jamais mélanger les conducteurs et totaliser par trajet, par jour et par mois.

**Qui voit quoi** : Kevin (rôle `admin`, « Patron ») voit tout ; Elodie et Andy (rôle `chauffeur`) ne voient que leurs trajets et leurs tickets. C'est appliqué à trois niveaux : filtres serveur, RLS (`trips_driver`, `fuel_tickets_driver`) et stockage (`fuel-tickets/<entreprise>/<conducteur>/…`).

- **Journal** — `/trajets` (patron, bureau) et `/chauffeur` (conducteur, téléphone) : mois par mois, trajets groupés par jour, **total par trajet** (plusieurs tickets possibles), **total du jour**, et **total du mois tout en bas**. Côté patron, un onglet par conducteur avec son total ; la vue « Tous » sépare chaque conducteur dans sa propre section. Recherche par ville, immatriculation ou modèle.
- **Trajet prévu par le patron** : Kevin note qui, où et quand (case « À compléter par le conducteur », véhicule facultatif). Le trajet apparaît chez le conducteur dans « À compléter » : il ajoute le véhicule, les km et ses tickets, puis **valide**. La base refuse de valider un trajet sans immatriculation ni modèle (migration 0013, colonne `completed_at`).
- **Trajet** : conducteur, date (ou plusieurs jours), départ, arrivée, **immatriculation** (normalisée AB-123-CD) et **modèle exact** (rempli automatiquement pour un véhicule déjà saisi), kilomètres, remarque.
- **Scanner de ticket** (dans le navigateur, sans appli à installer) : photo → détection du ticket et cadrage par 4 coins → **redressement de perspective** → rendu *Document* (fond blanc, ombres retirées), *Noir & blanc* ou *Couleur* → saisie du montant TTC, litres, carburant, station. « Enregistrer et scanner un autre » pour enchaîner les tickets d'un même trajet.
- **Le ticket suit le trajet** : la base force le conducteur du ticket à celui du trajet (trigger `fuel_ticket_from_trip`) ; si le trajet change de conducteur, ses tickets suivent (`trip_driver_changed`).
- **PDF** :
  - `/api/pdf/ticket/<id>` : le ticket sur une **feuille A4** (conducteur, trajet, véhicule, montant, scan) ;
  - `/api/pdf/releve?conducteur=<id>&mois=AAAA-MM` : **relevé mensuel d'un conducteur** (un par personne) — trajets jour par jour, total par trajet et par jour, total du mois en bas, puis une page A4 par ticket en annexe. Un conducteur n'obtient que le sien.
- **Lecture automatique** : chaque ticket déclenche le webhook `fuel_ticket_ocr` (URL signée 1 h du scan). n8n renvoie le montant lu ; s'il diffère du montant saisi, le ticket est signalé « à vérifier » chez le patron. Les champs vides (litres, station, carburant) sont complétés.
- **Tableau de bord** du patron : carburant du mois (comparé à la même période du mois précédent), trajets, tickets, litres, un bloc par conducteur, trajets du jour, trajets sans ticket et montants à vérifier.

## Vue mobile chauffeur (missions, masquée depuis le module 10)

Espace `/chauffeur` (rôle chauffeur ; l'administrateur y voit les missions de tous les chauffeurs), pensé pour le téléphone :

- **Mes missions** : missions du jour (en cours en premier), à venir sur 7 jours, livrées récemment.
- **Fiche mission** : progression Enlèvement → Transport → Livraison, adresses avec boutons Google Maps, Waze et Appeler, bouton « Je pars vers la livraison », partage de position (toutes les 2 min, à l'initiative du chauffeur) pour la page de suivi du client.
- **PV d'enlèvement et de livraison**, un par véhicule, en 4 étapes :
  1. photos des 4 faces et du compteur (appareil photo arrière, compression dans le navigateur, envoi immédiat dans le bucket privé `delivery-reports`, dossier `<entreprise>/<mission>/`) ;
  2. kilométrage et niveau de carburant ;
  3. dommages sur un schéma du véhicule (zone, type, gravité, précision, photo facultative) ;
  4. nom et signature au doigt du remettant ou du réceptionnaire, réserves, case de confirmation.
- Quand chaque véhicule a son PV, la mission passe automatiquement à **Enlevée** ou **Livrée** (facture brouillon, automatisations `mission_status_changed` et `mission_delivered` avec le lien des PV).
- **PDF du PV** : `/api/pdf/pv/<id>` (photos, relevés, dommages, réserves, signature, position GPS), aussi listé avec vignettes dans la fiche mission côté exploitant.

Sécurité : le chauffeur ne lit que ses missions (RLS `missions_driver_read`, `reports_driver`) ; les changements de statut passent par le serveur après vérification de l'affectation.

## Webhooks n8n

<!-- webhooks:start -->

Chaque automatisation appelle en `POST` l'URL n8n définie dans la page Automatisations
ou, à défaut, dans la variable d'environnement indiquée. En-têtes envoyés :
`Content-Type: application/json` et `X-Webhook-Secret: <N8N_WEBHOOK_SECRET>`.

Enveloppe commune :

```json
{ "event": "<clé>", "sent_at": "2026-12-01T08:00:00.000Z", "company_id": "uuid", "data": { … } }
```

Retours de n8n : `POST /api/webhooks/n8n/<clé>` avec l'en-tête `X-Webhook-Secret`
(corps : l'objet de retour seul, ou `{ "data": { … } }`). Chaque appel et chaque retour
est inscrit au journal `automation_logs`.

| # | Clé | Automatisation | Déclencheur | Variable d'environnement |
|---|-----|----------------|-------------|--------------------------|
| 1 | `quote_created` | Envoi du devis (Transport) | Nouvelle demande de devis (formulaire public ou saisie) et envoi d'un devis | `N8N_WEBHOOK_QUOTE_CREATED` |
| 2 | `quote_reminder` | Relance des devis (Transport) | Devis non signé à J+3 et J+7 — tâche quotidienne | `N8N_WEBHOOK_QUOTE_REMINDER` |
| 3 | `mission_confirmed` | Feuille de route chauffeur (Transport) | Mission confirmée | `N8N_WEBHOOK_MISSION_CONFIRMED` |
| 4 | `mission_status_changed` | Suivi client (Transport) | Changement de statut d'une mission | `N8N_WEBHOOK_MISSION_STATUS_CHANGED` |
| 5 | `mission_delivered` | Facturation automatique (Facturation) | Facture émise | `N8N_WEBHOOK_MISSION_DELIVERED` |
| 6 | `invoice_reminder` | Relance des impayés (Facturation) | Facture impayée à J+7, J+15 et J+30 après l'échéance — tâche quotidienne | `N8N_WEBHOOK_INVOICE_REMINDER` |
| 7 | `document_expiring` | Alertes documents (Flotte & chauffeurs) | Échéance à J-30 et J-7 — tâche quotidienne | `N8N_WEBHOOK_DOCUMENT_EXPIRING` |
| 8 | `stock_dormant` | Stock dormant (Véhicules d'occasion) | Véhicule en stock depuis plus de 60 jours — tâche quotidienne | `N8N_WEBHOOK_STOCK_DORMANT` |
| 9 | `vehicle_for_sale` | Annonce IA (Véhicules d'occasion) | Véhicule passé « En vente » | `N8N_WEBHOOK_VEHICLE_FOR_SALE` |
| 10 | `weekly_report` | Rapport hebdomadaire (Pilotage) | Chaque lundi matin — tâche quotidienne | `N8N_WEBHOOK_WEEKLY_REPORT` |
| 11 | `document_ocr` | Lecture IA des documents (Véhicules d'occasion) | Carte grise ou facture d'achat ajoutée à un véhicule | `N8N_WEBHOOK_DOCUMENT_OCR` |
| 12 | `fuel_ticket_ocr` | Lecture des tickets carburant (Flotte & chauffeurs) | Ticket carburant scanné par un conducteur | `N8N_WEBHOOK_FUEL_TICKET_OCR` |

#### `quote_created` — Envoi du devis

Génère le devis PDF et l'envoie par email au client.

Champ `data` envoyé :

```json
{
  "request_id": "uuid",
  "quote_id": "uuid",
  "number": "D-2026-0004",
  "contact_name": "Bastien Morel",
  "contact_email": "client@example.com",
  "pickup": "Place Bellecour 69002 Lyon",
  "delivery": "Place de la Comédie 34000 Montpellier",
  "price_ht": 355,
  "price_ttc": 426,
  "pdf_url": "https://…/api/pdf/devis/<id>"
}
```

Retour attendu sur `/api/webhooks/n8n/quote_created` :

```json
{
  "quote_id": "uuid",
  "sent": true
}
```

#### `quote_reminder` — Relance des devis

Relance les devis envoyés restés sans réponse.

Champ `data` envoyé :

```json
{
  "quote_id": "uuid",
  "number": "D-2026-0004",
  "client": {
    "display_name": "…",
    "email": "…"
  },
  "days_since_sent": 3,
  "reminder": 1,
  "total_ttc": 426,
  "pdf_url": "…"
}
```

#### `mission_confirmed` — Feuille de route chauffeur

Envoie la feuille de route au chauffeur par SMS ou WhatsApp.

Champ `data` envoyé :

```json
{
  "mission_id": "uuid",
  "number": 124,
  "pickup": "…",
  "delivery": "…",
  "planned_pickup_at": "2026-12-08T08:00:00Z",
  "driver": {
    "full_name": "Karim Benali",
    "phone": "06…"
  },
  "client": {
    "display_name": "…",
    "phone": "…"
  },
  "tracking_url": "https://…/suivi/<token>"
}
```

#### `mission_status_changed` — Suivi client

Informe le client à chaque étape de sa mission (email / SMS).

Champ `data` envoyé :

```json
{
  "mission_id": "uuid",
  "number": 124,
  "from": "planifiee",
  "to": "enlevee",
  "client": {
    "email": "…",
    "phone": "…"
  },
  "tracking_url": "…"
}
```

#### `mission_delivered` — Facturation automatique

Envoie la facture au client dès son émission (mission livrée ou vente).

Champ `data` envoyé :

```json
{
  "invoice_id": "uuid",
  "number": "F-2026-0343",
  "kind": "transport",
  "client": {
    "email": "…"
  },
  "total_ttc": 792,
  "due_date": "2026-12-31",
  "pdf_url": "…"
}
```

Retour attendu sur `/api/webhooks/n8n/mission_delivered` :

```json
{
  "invoice_id": "uuid",
  "sent": true
}
```

#### `invoice_reminder` — Relance des impayés

Relance les factures échues et non réglées ; les passe au statut « en retard ».

Champ `data` envoyé :

```json
{
  "invoice_id": "uuid",
  "number": "F-2026-0264",
  "client": {
    "display_name": "…",
    "email": "…"
  },
  "days_overdue": 15,
  "reminder": 2,
  "balance": 1758,
  "pdf_url": "…"
}
```

#### `document_expiring` — Alertes documents

Prévient l'administrateur des échéances flotte et chauffeurs (CT, assurance, permis, FIMO…).

Champ `data` envoyé :

```json
{
  "items": [
    {
      "type": "truck_deadline",
      "title": "Porteur 8 places (FG-482-KL) — Contrôle technique",
      "due_date": "2026-12-08",
      "days_left": 7
    }
  ]
}
```

#### `stock_dormant` — Stock dormant

Signale les véhicules immobilisés avec une suggestion de baisse de prix.

Champ `data` envoyé :

```json
{
  "vehicles": [
    {
      "vehicle_id": "uuid",
      "reference": "VO-0013",
      "title": "Ford Fiesta",
      "days_in_stock": 74,
      "price": 9200,
      "suggested_price": 8900
    }
  ]
}
```

#### `vehicle_for_sale` — Annonce IA

Rédige l'annonce optimisée Leboncoin / La Centrale (bouton « Générer l'annonce » ou mise en vente).

Champ `data` envoyé :

```json
{
  "vehicle_id": "uuid",
  "reference": "VO-0013",
  "make": "Ford",
  "model": "Fiesta",
  "year": 2021,
  "mileage": 38814,
  "options": [
    "GPS"
  ],
  "price": 9200
}
```

Retour attendu sur `/api/webhooks/n8n/vehicle_for_sale` :

```json
{
  "vehicle_id": "uuid",
  "title": "Ford Fiesta 1.0 EcoBoost…",
  "text": "Texte de l'annonce…"
}
```

#### `weekly_report` — Rapport hebdomadaire

Envoie les indicateurs de la semaine au dirigeant.

Champ `data` envoyé :

```json
{
  "week": "2026-W49",
  "revenue_ht": 31250,
  "transport_ht": 11250,
  "vo_ht": 20000,
  "missions_delivered": 12,
  "vehicles_sold": 2,
  "unpaid_amount": 5880,
  "late_missions": 2,
  "alerts": 7
}
```

#### `document_ocr` — Lecture IA des documents

Lit la carte grise ou la facture d'achat importée et pré-remplit la fiche véhicule.

Champ `data` envoyé :

```json
{
  "vehicle_id": "uuid",
  "document_id": "uuid",
  "doc_type": "carte_grise",
  "file_url": "URL signée valable 1 h"
}
```

Retour attendu sur `/api/webhooks/n8n/document_ocr` :

```json
{
  "vehicle_id": "uuid",
  "fields": {
    "vin": "VF1…",
    "plate": "AB-123-CD",
    "first_registration": "2019-05-14",
    "make": "Renault",
    "model": "Clio",
    "fiscal_power": 4
  }
}
```

#### `fuel_ticket_ocr` — Lecture des tickets carburant

Lit le ticket scanné (montant, litres, station, carburant) pour contrôler la saisie du conducteur.

Champ `data` envoyé :

```json
{
  "ticket_id": "uuid",
  "trip_id": "uuid",
  "driver": "Elodie",
  "amount_ttc": 78.15,
  "ticket_date": "2026-12-02",
  "image_url": "URL signée valable 1 h"
}
```

Retour attendu sur `/api/webhooks/n8n/fuel_ticket_ocr` :

```json
{
  "ticket_id": "uuid",
  "fields": {
    "amount_ttc": 78.15,
    "liters": 45.2,
    "station": "Station du Rhône",
    "fuel_type": "Gazole"
  }
}
```

<!-- webhooks:end -->

## Design system

Composants réutilisables dans `src/components/glass` :

| Composant | Rôle |
|-----------|------|
| `GlowBackground` | Fond dégradé animé avec blobs lumineux |
| `GlassCard` / `GlassCardHeader` | Carte en verre (option `interactive` : lift + halo coloré) |
| `KpiCard` | Indicateur avec compteur animé, icône et tendance |
| `AnimatedCounter` | Compteur animé (€, nombre, %, jours) |
| `StatusBadge` | Badge de statut générique (missions, véhicules, factures…) |
| `PageHeader` | Titre de page + actions |
| `Shimmer`, `KpiSkeleton`, `CardSkeleton` | États de chargement |

Couleurs métier (classes Tailwind) : `transport` (cyan), `vo` (ambre), `success` (vert), `danger` (rouge), `violet`.
Formatage français dans `src/lib/format.ts` (€, JJ/MM/AAAA, fuseau Europe/Paris).

Le thème (sombre par défaut) et l'état replié de la sidebar sont mémorisés dans `localStorage` et appliqués avant l'affichage, sans flash.
