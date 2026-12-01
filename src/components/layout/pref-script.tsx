/**
 * Script inline exécuté avant le premier affichage :
 * applique le thème (sombre par défaut) et l'état replié de la sidebar
 * depuis localStorage, sans flash.
 */
const SCRIPT = `(function(){try{var d=document.documentElement;var t=localStorage.getItem('theme');if(t==='light'){d.classList.remove('dark')}else{d.classList.add('dark')}if(localStorage.getItem('sidebar')==='collapsed'){d.setAttribute('data-sidebar','collapsed')}}catch(e){}})();`;

export function PrefScript() {
  return (
    <script
      // Évite l'avertissement React sur les <script> rendus côté client.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: SCRIPT }}
    />
  );
}
