import { Suspense } from "react";
import { CardSkeleton, PageHeader } from "@/components/glass";
import { ProfileForm } from "@/components/settings/profile-form";
import { getMyProfile } from "@/lib/data/settings";
import { isDemoMode } from "@/lib/demo/store";

export const metadata = { title: "Mon compte" };

/** Accessible à tous les rôles (pas de contrôle de route : uniquement son propre profil). */
async function Account() {
  const profile = await getMyProfile();
  return <ProfileForm profile={profile} demo={isDemoMode} />;
}

export default function AccountPage() {
  return (
    <>
      <PageHeader title="Mon compte" description="Vos informations personnelles et votre mot de passe." />
      <Suspense fallback={<CardSkeleton />}>
        <Account />
      </Suspense>
    </>
  );
}
