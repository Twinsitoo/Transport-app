# AutoFlow — Transport & VO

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
- le badge **Mode démo** (barre du haut) permet de visiter l'app avec chaque rôle ;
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
| 4 | Transport / convoyage | ✅ (PV chauffeur au module 9) |
| 5 | Véhicules d'occasion | ✅ |
| 6 | Facturation | ✅ |
| 7 | Automatisations | ⏳ |
| 8 | Paramètres | ⏳ |
| 9 | Vue mobile chauffeur | ⏳ |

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
