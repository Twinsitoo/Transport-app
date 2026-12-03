"use client";

import { Check, Loader2, Mail, Pencil, Trash2, UserPlus, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field, inputClass } from "@/components/forms/field";
import { GlassCard, GlassCardHeader } from "@/components/glass";
import { Button } from "@/components/ui/button";
import { ACTIVE_ROLES, ROLE_LABELS, type Role } from "@/lib/auth/roles";
import type { DriverOption, UserRow } from "@/lib/data/settings";
import { changeUserActive, changeUserRole, deleteUser, inviteUser, linkDriver, renameUser } from "@/lib/settings/actions";
import { cn } from "@/lib/utils";

const ROLE_HINTS: Record<Role, string> = {
  admin: "Patron : voit tous les trajets, tickets et relevés",
  exploitant: "Demandes, missions, planning, flotte, factures transport",
  commercial_vo: "Stock VO, achats, ventes, factures VO",
  chauffeur: "Ses trajets et ses tickets uniquement (vue mobile)",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Utilisateurs : invitation, rôle, activation, lien avec une fiche chauffeur. */
export function UsersPanel({ users, drivers, demo }: { users: UserRow[]; drivers: DriverOption[]; demo: boolean }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("chauffeur");
  const [driverId, setDriverId] = useState("");
  const [password, setPassword] = useState("");
  const [inviting, startInvite] = useTransition();
  const [busy, startBusy] = useTransition();
  const freeDrivers = drivers.filter((d) => !d.profile_id);
  /** Utilisateur dont le nom est en cours de modification. */
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    startBusy(async () => {
      const res = await fn();
      if (res.ok) toast.success(msg);
      else toast.error(res.error ?? "Action impossible");
    });

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <GlassCard>
        <GlassCardHeader title={`Utilisateurs (${users.length})`} description="Les droits sont aussi appliqués en base (RLS)" />
        <ul className="divide-y divide-border">
          {users.map((u) => {
            const linkable = u.role === "chauffeur";
            return (
              <li key={u.id} className={cn("grid gap-3 py-3 lg:grid-cols-[minmax(11rem,1fr)_150px_170px_auto_auto] lg:items-center", !u.is_active && "opacity-60")}>
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                    {initials(u.full_name || u.email)}
                  </span>
                  {editing?.id === u.id ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = editing.name;
                        startBusy(async () => {
                          const res = await renameUser(u.id, name);
                          if (!res.ok) return void toast.error(res.error);
                          toast.success("Nom modifié");
                          setEditing(null);
                        });
                      }}
                    >
                      <input
                        autoFocus
                        aria-label="Nom et prénom"
                        className={cn(inputClass, "h-9 min-w-0 flex-1")}
                        value={editing.name}
                        onChange={(e) => setEditing({ id: u.id, name: e.target.value })}
                        onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                      />
                      <Button type="submit" size="icon-sm" aria-label="Enregistrer le nom" disabled={busy}>
                        {busy ? <Loader2 className="animate-spin" /> : <Check />}
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Annuler" onClick={() => setEditing(null)}>
                        <X />
                      </Button>
                    </form>
                  ) : (
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-sm font-medium">
                        <span className="truncate">{u.full_name || "—"}</span>
                        {u.is_self && <span className="text-xs text-muted-foreground">(vous)</span>}
                        <button
                          type="button"
                          aria-label={`Modifier le nom de ${u.full_name || u.email}`}
                          title="Modifier le nom"
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          onClick={() => setEditing({ id: u.id, name: u.full_name })}
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  )}
                </div>
                <select
                  aria-label={`Rôle de ${u.full_name}`}
                  className={cn(inputClass, "h-9")}
                  value={u.role}
                  disabled={busy || u.is_self}
                  title={u.is_self ? "Vous ne pouvez pas modifier votre propre rôle" : undefined}
                  onChange={(e) => run(() => changeUserRole(u.id, e.target.value as Role), `Rôle mis à jour : ${ROLE_LABELS[e.target.value as Role]}`)}
                >
                  {[...new Set<Role>([...ACTIVE_ROLES, u.role])].map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                {linkable ? (
                  <select
                    aria-label={`Fiche chauffeur de ${u.full_name}`}
                    className={cn(inputClass, "h-9", !u.driver_id && "border-vo/60")}
                    value={u.driver_id ?? ""}
                    disabled={busy}
                    onChange={(e) => run(() => linkDriver(u.id, e.target.value || null), "Fiche chauffeur liée")}
                  >
                    <option value="">— Fiche chauffeur à lier —</option>
                    {drivers
                      .filter((d) => !d.profile_id || d.profile_id === u.id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <span className="hidden text-xs text-muted-foreground lg:block">{ROLE_HINTS[u.role]}</span>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className={cn("rounded-lg", u.is_active ? "" : "border-success/40 text-success")}
                  disabled={busy || u.is_self}
                  onClick={() => {
                    if (u.is_active && !window.confirm(`Désactiver le compte de ${u.full_name} ? La connexion sera bloquée.`)) return;
                    run(() => changeUserActive(u.id, !u.is_active), u.is_active ? "Compte désactivé" : "Compte réactivé");
                  }}
                >
                  {u.is_active ? "Désactiver" : "Réactiver"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={busy || u.is_self}
                  title={u.is_self ? "Vous ne pouvez pas supprimer votre propre compte" : "Supprimer le compte"}
                  onClick={() => {
                    const who = u.full_name || u.email;
                    if (
                      !window.confirm(
                        `Supprimer définitivement le compte de ${who} ? La personne ne pourra plus se connecter. Ses trajets et tickets déjà enregistrés sont conservés. Cette action est irréversible.`,
                      )
                    )
                      return;
                    run(() => deleteUser(u.id), `Compte de ${who} supprimé`);
                  }}
                >
                  <Trash2 /> <span className="lg:sr-only">Supprimer</span>
                </Button>
              </li>
            );
          })}
        </ul>
      </GlassCard>

      <GlassCard className="xl:self-start">
        <GlassCardHeader title="Inviter un utilisateur" description={demo ? "Mode démo : aucun email envoyé" : "Un email d'invitation est envoyé pour choisir le mot de passe"} />
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startInvite(async () => {
              const res = await inviteUser({ email, fullName: name, role, driverId: driverId || null, password });
              if (!res.ok) return void toast.error(res.error);
              toast.success(demo ? "Utilisateur ajouté" : password ? `Compte créé pour ${email}` : `Invitation envoyée à ${email}`);
              setPassword("");
              setEmail("");
              setName("");
              setDriverId("");
            });
          }}
        >
          <Field label="Nom et prénom" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Email" required>
            <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Rôle">
            <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {ACTIVE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </Field>
          <p className="text-xs text-muted-foreground">{ROLE_HINTS[role]}</p>
          {role === "chauffeur" && (
            <Field label="Fiche chauffeur">
              <select className={inputClass} value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                <option value="">— Créer sa fiche automatiquement —</option>
                {freeDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!demo && (
            <Field label="Mot de passe provisoire" hint="facultatif">
              <input
                type="text"
                autoComplete="new-password"
                className={inputClass}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Laisser vide pour envoyer un email"
                minLength={10}
              />
            </Field>
          )}
          {!demo && password && (
            <p className="text-xs text-muted-foreground">
              Aucun email n&apos;est envoyé : transmettez ce mot de passe à la personne. Elle pourra le changer ensuite.
            </p>
          )}
          <Button type="submit" disabled={inviting} className="h-10 w-full rounded-xl">
            {inviting ? <Loader2 className="animate-spin" /> : demo || password ? <UserPlus /> : <Mail />}
            {demo ? "Ajouter" : password ? "Créer le compte" : "Envoyer l'invitation"}
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
