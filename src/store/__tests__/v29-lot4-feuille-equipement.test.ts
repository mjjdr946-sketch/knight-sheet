/**
 * v29 LOT 4 — Feuille + Équipement en 2 sous-onglets (kit UI/UX).
 * Gardes de source des refontes UI + scénario réel de préremplissage Dés.
 */
import { describe, it, expect } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FEUILLE = (require('fs').readFileSync('app/personnage/feuille/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans commentaires
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EQUIP = (require('fs').readFileSync('app/personnage/equipement/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans commentaires
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DES = require('fs').readFileSync('app/personnage/des/page.tsx', 'utf8');

describe('LOT 4 — Feuille en 2 sous-onglets (kit)', () => {
  it('barre « Fiche de jeu » (défaut) / « Évolution & Réglages »', () => {
    expect(FEUILLE).toContain("useState<'fiche' | 'evolution'>('fiche')");
    expect(FEUILLE).toContain("bg-[#F5B82E] text-black");
    expect(FEUILLE).toContain("'Évolution & Réglages'");
  });

  it('Fiche de jeu : dérivées + 5 ASPECTS en grilles 3 col + badge OD + tap carac → lanceur pré-rempli', () => {
    expect(FEUILLE).toContain('grid grid-cols-3 gap-1.5');
    expect(FEUILLE).toContain('router.push(`/personnage/des?base=${t}`)');
    expect(FEUILLE).toContain('h-1.5 w-1.5 bg-neon-cyan'); // diode du badge OD
    expect(FEUILLE).toContain('odParTrait');
  });

  it('Évolution & Réglages : scellement, XP/PG, cinématique, valeur du chevalier', () => {
    expect(FEUILLE).toContain("sousOnglet === 'evolution'");
    expect(FEUILLE).toContain('<XpWidget />');
    expect(FEUILLE).toContain('<ValeurChevalier />');
    expect(FEUILLE).toContain('setCinematique');
    // widget XP : plus d'alert() natif (kit) — toast discret
    expect(FEUILLE).not.toMatch(/\balert\(/);
  });
});

describe('LOT 4 — Équipement en 2 sous-onglets (kit)', () => {
  it('barre « Mon Armure » (défaut) / « Armurerie »', () => {
    expect(EQUIP).toContain("useState<'armure' | 'armurerie'>('armure')");
    expect(EQUIP).toContain("'Mon Armure'");
    expect(EQUIP).toContain("'Armurerie'");
  });

  it('Mon Armure : modules ON/OFF avec coûts PE (activerModule)', () => {
    expect(EQUIP).toContain("sousOngletEquip === 'armure'");
    expect(EQUIP).toContain('activerModule(m.id, m.etat');
    expect(EQUIP).toContain('coutPE ? `${m.coutPE} PE`');
  });

  it('Armurerie : recherche + filtres catégorie + RARETÉ EN CARROUSEL horizontal ; méta-armure/Necromancer toujours en dernier', () => {
    expect(EQUIP).toContain("sousOngletEquip === 'armurerie'");
    expect(EQUIP).toContain('Rechercher (nom ou effet)…');
    // carrousel horizontal (kit) : shrink-0 + overflow-x-auto, puces rondes
    expect(EQUIP).toContain('shrink-0 rounded-full border px-3');
    // LOT 1 §4 conservé : le changement d'armure reste APRÈS le catalogue
    const iCatalogue = EQUIP.indexOf('Catalogue d');
    const iModulesPrestige = EQUIP.indexOf('titre="Modules de prestige"');
    const iChanger = EQUIP.indexOf('titre="Changer de méta-armure"');
    const iNecro = EQUIP.indexOf('Devenir Necromancer');
    const iVestiaire = EQUIP.indexOf('Vestiaire — armements acquis');
    expect(iVestiaire).toBeGreaterThan(-1);
    expect(iVestiaire).toBeLessThan(iCatalogue);
    // LOT 1 §4 conservé : méta-armure + Necromancer en DERNIER
    expect(iChanger).toBeGreaterThan(iModulesPrestige);
    expect(iNecro).toBeGreaterThan(iChanger);
  });
});

describe('LOT 4 — Dés : lanceur PRÉ-REMPLI depuis la Feuille (?base=X)', () => {
  it('la page lit le paramètre base et l\u2019applique au lancement', () => {
    expect(DES).toContain("new URLSearchParams(window.location.search).get('base')");
    expect(DES).toContain('changerBase(baseUrl)');
  });
});
