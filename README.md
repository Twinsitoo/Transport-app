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

## Avancement

| # | Module | Statut |
|---|--------|--------|
| 1 | Design system et layout | ✅ |
| 2 | Auth et rôles | ⏳ |
| 3 | Dashboard | ⏳ |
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
