import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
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
