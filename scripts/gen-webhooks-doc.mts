// Génère la section « Webhooks n8n » du README à partir du catalogue des automatisations.
// Usage : npm run docs:webhooks
import { readFileSync, writeFileSync } from "node:fs";
import { AUTOMATION_CATALOG, CATEGORY_LABELS } from "../src/lib/automations/catalog.ts";

const START = "<!-- webhooks:start -->";
const END = "<!-- webhooks:end -->";

const lines: string[] = [
  START,
  "",
  "Chaque automatisation appelle en `POST` l'URL n8n définie dans la page Automatisations",
  "ou, à défaut, dans la variable d'environnement indiquée. En-têtes envoyés :",
  "`Content-Type: application/json` et `X-Webhook-Secret: <N8N_WEBHOOK_SECRET>`.",
  "",
  "Enveloppe commune :",
  "",
  "```json",
  '{ "event": "<clé>", "sent_at": "2026-12-01T08:00:00.000Z", "company_id": "uuid", "data": { … } }',
  "```",
  "",
  "Retours de n8n : `POST /api/webhooks/n8n/<clé>` avec l'en-tête `X-Webhook-Secret`",
  "(corps : l'objet de retour seul, ou `{ \"data\": { … } }`). Chaque appel et chaque retour",
  "est inscrit au journal `automation_logs`.",
  "",
  "| # | Clé | Automatisation | Déclencheur | Variable d'environnement |",
  "|---|-----|----------------|-------------|--------------------------|",
  ...AUTOMATION_CATALOG.map(
    (c, i) =>
      `| ${i + 1} | \`${c.key}\` | ${c.name} (${CATEGORY_LABELS[c.category]}) | ${c.trigger}${c.scheduled ? " — tâche quotidienne" : ""} | \`N8N_WEBHOOK_${c.key.toUpperCase()}\` |`,
  ),
  "",
];

for (const c of AUTOMATION_CATALOG) {
  lines.push(`#### \`${c.key}\` — ${c.name}`, "", c.description, "", "Champ `data` envoyé :", "", "```json", JSON.stringify(c.example, null, 2), "```", "");
  if (c.callback) {
    lines.push(`Retour attendu sur \`/api/webhooks/n8n/${c.key}\` :`, "", "```json", JSON.stringify(c.callback, null, 2), "```", "");
  }
}
lines.push(END);

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const block = lines.join("\n");
const next = readme.includes(START)
  ? readme.replace(new RegExp(`${START}[\\s\\S]*?${END}`), block)
  : readme.replace("## Design system", `## Webhooks n8n\n\n${block}\n\n## Design system`);
writeFileSync(new URL("../README.md", import.meta.url), next);
console.log(`README : ${AUTOMATION_CATALOG.length} webhooks documentés.`);
