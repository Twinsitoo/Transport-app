"use client";

import dynamic from "next/dynamic";
import { Shimmer } from "@/components/glass";

/** Leaflet manipule window : chargé uniquement côté navigateur. */
export const MissionsMapLazy = dynamic(() => import("./missions-map"), {
  ssr: false,
  loading: () => <Shimmer className="h-full w-full rounded-xl" />,
});
