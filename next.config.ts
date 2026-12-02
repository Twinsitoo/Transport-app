import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // PV chauffeur en mode démo : les photos compressées transitent par l’action serveur.
    serverActions: { bodySizeLimit: "4mb" },
    // Espace entièrement authentifié : chaque page lit la session et diffuse son
    // contenu derrière <Suspense> (squelettes). La validation automatique
    // « instant navigation » ne s'applique qu'aux segments qui exportent `instant`.
    instantInsights: {
      validationLevel: "manual-warning",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
