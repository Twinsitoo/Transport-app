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
| 4 | Transport / convoyage | ⏳ |
| 5 | Véhicules d'occasion | ⏳ |
| 6 | Facturation | ⏳ |
| 7 | Automatisations | ⏳ |
| 8 | Paramètres | ⏳ |
| 9 | Vue mobile chauffeur | ⏳ |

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
