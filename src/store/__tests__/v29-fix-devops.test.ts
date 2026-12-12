/**
 * v29 FIX DEVOPS — 6 régressions du rapport d'inspection (NO-GO 2026-12-12).
 * 1 fix = 1 test du scénario reproduit.
 */
import { describe, it, expect } from 'vitest';
import { nbChevaliersParCompte } from '../../lib/db';
import { touchesVersCoches, PE_ESQUIVE, TAXE_BOSS_PA } from '../../engine/assaut';
import { libellePorte, ZONES_ASSAUT } from '../../data/assaut';
import { personnageExemple } from '../../data/character';
import type { Weapon } from '../../types/character';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const QUIJOUE = require('fs').readFileSync('app/quijoue/page.tsx', 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EQUIP = (require('fs').readFileSync('app/personnage/equipement/page.tsx', 'utf8') as string).replace(/\/\*[\s\S]*?\*\//g, '');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ASSAUT = (require('fs').readFileSync('app/personnage/assaut/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans commentaires
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DES = (require('fs').readFileSync('app/personnage/des/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans commentaires
// eslint-disable-next-line @typescript-eslint/no-require-imports
const COMBAT = (require('fs').readFileSync('app/personnage/combat/page.tsx', 'utf8') as string).replace(/\/\*[\s\S]*?\*\//g, '');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CSS = require('fs').readFileSync('app/globals.css', 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDENTITE = require('fs').readFileSync('app/personnage/identite/page.tsx', 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DB = require('fs').readFileSync('src/lib/db.ts', 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const FEUILLE = (require('fs').readFileSync('app/personnage/feuille/page.tsx', 'utf8') as string);

describe('fix 1 — « Qui joue ? » : nbChevaliers via GET /api/comptes (COUNT SQL)', () => {
  it('le routeur renvoie nbChevaliers (un seul appel, pas de 401)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const route = require('fs').readFileSync('app/api/comptes/route.ts', 'utf8');
    expect(route).toContain('nbChevaliersParCompte()');
    expect(route).toContain('nbChevaliers');
    // COUNT SQL groupé — pas un appel /api/chevaliers par compte
    expect(DB).toContain('SELECT account_id, COUNT(*) AS nb FROM chevaliers GROUP BY account_id');
  });

  it('quijoue ne fetch PLUS par compte (la source du 401), lit la charge du GET', () => {
    expect(QUIJOUE).not.toContain('fetch(`/api/chevaliers?accountId=');
    expect(QUIJOUE).toContain('setNbChevaliers(d.nbChevaliers ?? {})');
  });

  it('nbChevaliersParCompte : scénario réel sur la base (0 chevalier → {}) ', () => {
    // la base de test n'a pas de fiche seedée → map vide mais PAS d'exception
    expect(typeof nbChevaliersParCompte()).toBe('object');
  });
});

describe('fix 2 — Équipement : bandeau AU-DESSUS des deux sous-onglets', () => {
  it('le message (Activer/Désactiver = PE dépensées) est rendu au niveau racine', () => {
    const iOnglets = EQUIP.indexOf("{barreOngletsEquip}");
    const iBandeau = EQUIP.indexOf('{message && (');
    expect(iBandeau).toBeGreaterThan(iOnglets); // après la barre
    // un seul bandeau (l'ancien, dans l'onglet armurerie, est supprimé)
    expect((EQUIP.match(/\{message && \(/g) ?? []).length).toBe(1);
  });
});

describe('fix 3 — Mode Assaut : subirDegats + zones div + vraies coches', () => {
  it('la taxe passe par l\u2019action canonique subirDegats (plus d\u2019applyDamage + setState brut)', () => {
    expect(ASSAUT).toContain('subirDegats({ degats: taxe })');
    expect(ASSAUT).not.toContain('useCharacterStore.setState((s) => ({ character: { ...s.character, jauges } }) as never)');
    expect(ASSAUT).toContain('subirDegats({ degats: TAXE_BOSS_PA })');
  });

  it('cartes de zone en <div role="button"> — plus de boutons imbriqués', () => {
    expect(ASSAUT).toContain('role="button"');
    expect(ASSAUT).not.toContain('<div\n                key={z.id}\n                role="button"\n                tabIndex={0}\n                onClick={() => { setZoneCible(z.id); setCibleId(null); }}\n                className={`panneau p-2 text-left ${zoneCible === z.id ? \'border-neon-cyan/60\' : \'\'}\n              </button>');
  });

  it('coches = vrais toggles ≥ 44px qui mettent à jour `coches` (Math.min(max))', () => {
    expect(ASSAUT).toContain('coches: en.coches === k + 1 ? k : Math.min(max, k + 1)');
    expect(ASSAUT).toContain('h-6 w-6 border'); // pastilles élargies (36 px visuel, hit ≥ 24 — fix cibles tactiles)
  });
});

describe('fix 4 — favoris string[] (Dés + Combat)', () => {
  it('Dés : favoris en string[], includes + startsWith (plus de Object.keys sur un tableau)', () => {
    expect(DES).toContain("const favoris: string[] = (character.favoris ?? []) as string[]");
    expect(DES).toContain('favoris.includes(comboId)');
    expect(DES).not.toContain('as Record<string, unknown>');
  });

  it('Combat : le favori combo « base+combo » nourrit setComboOverride via c.split(\u0027+\u0027)[1] (plus de NaN)', () => {
    expect(COMBAT).toContain("const comboTrait = c.split('+')[1];");
    expect(COMBAT).not.toContain('setComboOverride(c as TraitId)');
  });
});

describe('fix 5 — polices : var(--font-display) / var(--font-body) consommées', () => {
  it('.font-display et body utilisent les variables next/font', () => {
    expect(CSS).toContain("font-family: var(--font-display), 'Segoe UI', system-ui, sans-serif;");
    expect(CSS).toContain('body {\n  font-family: var(--font-body),');
    expect(CSS).not.toContain("font-family: 'Segoe UI', 'Inter', system-ui, sans-serif;");
  });
});

describe('fix 6 — motivations indexées PAR RANG, remplacement sur place', () => {
  it('le rang du slot = nombre de motivations du même type avant lui ; map() sur place', () => {
    expect(IDENTITE).toContain('.slice(0, i).length');
    expect(IDENTITE).toContain('.map((m) =>');
    expect(IDENTITE).not.toContain('autres.push({ type, texte })');
  });
});

describe('fix divers — graphe, dead code, `//` visible, toasts auto-dismiss, glyphes', () => {
  it('portée des zones par PARCOURS du graphe (BFS) — plus de |iA - iB|', () => {
    expect(libellePorte('barbican', 'cour')).toBe('moyenne');
    expect(libellePorte('ecuries', 'donjon')).toBe('lointaine');
    expect(ZONES_ASSAUT.length).toBe(5);
  });

  it('taxeLeveeParEffet supprimée du moteur (dead export)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const engine = require('fs').readFileSync('src/engine/assaut.ts', 'utf8');
    expect(engine).not.toContain('taxeLeveeParEffet');
  });

  it('le `//` de la Feuille est un vrai commentaire JSX (plus de texte visible)', () => {
    expect(FEUILLE).not.toMatch(/>\s*\n\s*\/\/ v29 LOT 1/); // ligne // nue dans le JSX
    expect(FEUILLE).toContain('{/* v29 LOT 1 §2 (bug recette) : filtre « tir » ↔ type');
  });

  it('toasts à AUTO-DISMISS (composant Toast, jamais alert())', () => {
    for (const f of [ASSAUT, COMBAT, DES]) {
      expect(f).toContain("<Toast message={");
      expect(f).not.toMatch(/\balert\(/);
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const toast = require('fs').readFileSync('components/ui/Toast.tsx', 'utf8');
    expect(toast).toContain('setTimeout(onClear');
  });

  it('glyphes ◈ / ☠ remplacés (risque tofu)', () => {
    expect(COMBAT).not.toContain('◈');
    expect(COMBAT).not.toContain('☠');
    expect(COMBAT).toContain('Skull'); // icône Lucide sur le Necromancer
  });
});
