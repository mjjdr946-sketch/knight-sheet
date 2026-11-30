#!/usr/bin/env node
/**
 * it. 24 §4 — Réconciliation `classe ← metaArmor.modele`.
 *
 * Contexte : les fiches créées avant le tranchage « la classe suit la
 * méta-armure » (IT. 20 §1) portent une `classe` héritée de la fiche neutre
 * (« paladin » par défaut) qui peut diverger de `metaArmor.modele` —
 * symptomatique constatée par NunnuN : « PSION vs paladin » sur une fiche
 * de test. La source de vérité est la méta-armure équipée.
 *
 * Idempotent : le 2e passage ne modifie rien (les fiches déjà cohérentes
 * sont comptées « déjà cohérentes » et ne sont pas réécrites).
 *
 * Usage (voir DEVOPS.md §Correctifs) :
 *   node scripts/reconcilier-classe.mjs            # dry-run : rapport, 0 écriture
 *   node scripts/reconcilier-classe.mjs --apply    # écrit (backup .bak avant)
 *
 * Environnement : KNIGHT_DB_PATH (défaut /data/knight.db — volume Docker).
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

// Mirror de src/types/character.ts ClassId (le script est standalone .mjs)
const CLASSES = new Set([
  'paladin', 'priest', 'barbarian', 'warrior', 'warmaster',
  'rogue', 'ranger', 'bard', 'wizard',
  'psion', 'monk', 'sorcerer', 'necromancer',
]);

const APPLY = process.argv.includes('--apply');
const DB_PATH = process.env.KNIGHT_DB_PATH ?? '/data/knight.db';

if (!fs.existsSync(DB_PATH)) {
  console.error(`[reconcilier-classe] DB absente : ${DB_PATH}`);
  process.exit(1);
}

const db = new Database(DB_PATH, { readonly: !APPLY });

if (APPLY) {
  // Backup AVANT toute écriture — via VACUUM INTO et non copyFileSync :
  // une copie de fichier brut peut être INCOHÉRENTE en mode WAL (les
  // transactions récentes vivent dans le -wal) ; VACUUM INTO produit une
  // copie fusionnée, cohérente, en une seule transaction. Un .bak par
  // exécution (horodatage = fichier neuf, VACUUM INTO refuse d'écraser).
  const bak = `${DB_PATH}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  db.exec(`VACUUM INTO '${bak}'`);
  console.log(`[reconcilier-classe] backup : ${bak}`);
}
const rows = db.prepare('SELECT id, nom, fiche_json FROM chevaliers').all();

let coherentes = 0;
let corrigees = 0;
let ignorees = 0;
const details = [];

const update = APPLY
  ? db.prepare("UPDATE chevaliers SET fiche_json = ?, mis_a_jour = datetime('now') WHERE id = ?")
  : null;

for (const row of rows) {
  let fiche;
  try { fiche = JSON.parse(row.fiche_json); } catch { ignorees++; continue; }
  const modele = fiche?.metaArmor?.modele;
  if (!modele) { ignorees++; details.push(`⚠ ${row.nom} (${row.id}) : pas de metaArmor.modele`); continue; }
  if (!CLASSES.has(modele)) {
    ignorees++;
    details.push(`⚠ ${row.nom} (${row.id}) : modele inconnu « ${modele} » — pas touché`);
    continue;
  }
  if (fiche.classe === modele) { coherentes++; continue; }
  details.push(`✚ ${row.nom} (${row.id}) : classe ${fiche.classe ?? '—'} → ${modele}`);
  corrigees++;
  if (APPLY) {
    fiche.classe = modele;
    update.run(JSON.stringify(fiche), row.id);
  }
}

console.log(`[reconcilier-classe] ${APPLY ? 'APPLY' : 'DRY-RUN'} — DB : ${DB_PATH}`);
console.log(`  fiches scannées : ${rows.length}`);
console.log(`  déjà cohérentes : ${coherentes}`);
console.log(`  à corriger      : ${corrigees}`);
console.log(`  ignorées        : ${ignorees}`);
for (const d of details) console.log(`  ${d}`);
if (!APPLY && corrigees > 0) console.log('\n  → relancer avec --apply pour écrire (backup .bak créé automatiquement).');

db.close();
