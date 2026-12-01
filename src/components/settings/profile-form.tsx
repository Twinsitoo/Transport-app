"use client";

import { KeyRound, Loader2, Save } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";
import { saveMyProfile } from "@/lib/settings/actions";
import { cn } from "@/lib/utils";

export function ProfileForm({
  profile,
  demo,
}: {
  profile: { full_name: string; email: string; phone: string | null; role: Role };
  demo: boolean;
}) {
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <GlassCard>
        <GlassCardHeader title="Mes informations" />
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await saveMyProfile({ fullName: name, phone });
              if (res.ok) toast.success("Profil enregistré");
              else toast.error(res.error);
            });
          }}
        >
          <Field label="Nom et prénom" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Téléphone">
            <input className={inputClass} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Email" hint={<span className="text-[10px]">identifiant de connexion</span>}>
            <input className={inputClass} value={profile.email} disabled />
          </Field>
          <Field label="Rôle" hint={<span className="text-[10px]">géré par l&apos;administrateur</span>}>
            <input className={inputClass} value={ROLE_LABELS[profile.role]} disabled />
          </Field>
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" disabled={pending} className="h-10 rounded-xl px-5">
              {pending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
            </Button>
          </div>
        </form>
      </GlassCard>
      <GlassCard className="lg:self-start">
        <GlassCardHeader title="Mot de passe" />
        {demo ? (
          <p className="text-sm text-muted-foreground">Mode démo : pas de connexion, donc pas de mot de passe.</p>
        ) : (
          <Link href="/mot-de-passe" className={cn(buttonVariants({ variant: "outline" }), "h-10 w-full rounded-xl")}>
            <KeyRound /> Changer mon mot de passe
          </Link>
        )}
      </GlassCard>
    </div>
  );
}
