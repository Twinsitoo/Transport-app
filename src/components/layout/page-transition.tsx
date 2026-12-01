/**
 * Transition douce à chaque changement de page (utilisée dans template.tsx,
 * qui est remonté à chaque navigation). Animation 100 % CSS : le contenu
 * rendu côté serveur est visible immédiatement, même avant l'hydratation.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
