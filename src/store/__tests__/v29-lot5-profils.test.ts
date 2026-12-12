/**
 * v29 LOT 5 — Entrée & profils (kit UI/UX) : Connexion visière + ENTRER Or,
 * Qui joue ? cartes profil, Mes Chevaliers liseré 3px + métadonnées + menu ⋮.
 */
import { describe, it, expect } from 'vitest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const LOGIN = (require('fs').readFileSync('app/login/page.tsx', 'utf8') as string).replace(/\/\*[\s\S]*?\*\//g, '');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const QUIJOUE = require('fs').readFileSync('app/quijoue/page.tsx', 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ACCUEIL = (require('fs').readFileSync('app/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans commentaires

describe('LOT 5 — Connexion (kit : hud-brackets + CTA ENTRER Or plein)', () => {
  it('repères visière sur le sas, CTA chanfreinée Or Camelot, texte noir', () => {
    expect(LOGIN).toContain('hud-brackets');
    expect(LOGIN).toContain('micro-grille');
    expect(LOGIN).toContain('bouton-primaire chanfrein');
    expect(LOGIN).not.toContain('rounded-2xl'); // coins nets (pas de rayon uniforme)
  });
});

describe('LOT 5 — Qui joue ? en cartes profil (monogramme, nb chevaliers, chevron)', () => {
  it('monogramme chanfreiné Or + compteur avec accord singulier/pluriel + chevron Lucide', () => {
    expect(QUIJOUE).toContain("c.nom.charAt(0).toUpperCase()");
    expect(QUIJOUE).toContain("nbChevaliers[c.id] ?? 0} chevalier");
    expect(QUIJOUE).toContain("> 1 ? 's' : ''");
    expect(QUIJOUE).toContain("import { ChevronRight } from 'lucide-react'");
    // compteur via le GET /api/comptes (COUNT SQL — fix devops : l'ancien appel
    // par compte tombait en 401 avant le choix du compte)
    expect(QUIJOUE).not.toContain('/api/chevaliers?accountId=');
    expect(QUIJOUE).toContain('nbChevaliers');
  });
});

describe('LOT 5 — Mes Chevaliers : liseré 3px, métadonnées #CBD5E1, menu ⋮', () => {
  it('liseré 3px couleur d\u2019armure + métadonnées #CBD5E1', () => {
    expect(ACCUEIL).toContain("borderLeft: `3px solid ${accent}`");
    expect(ACCUEIL).toContain("color: '#CBD5E1'");
  });

  it('menu ⋮ regroupant Dupliquer / Exporter / Supprimer (confirmation existante conservée)', () => {
    expect(ACCUEIL).toContain("import { MoreVertical } from 'lucide-react'");
    expect(ACCUEIL).toContain('Dupliquer');
    expect(ACCUEIL).toContain('Exporter');
    expect(ACCUEIL).toContain('Supprimer définitivement');
    expect(ACCUEIL).not.toContain('flex-1 rounded-lg border border-red-900/50'); // plus de bouton Supprimer isolé sur la carte
    // le retour Dupliquer/Exporter passe par un toast (jamais alert())
    expect(ACCUEIL).not.toMatch(/\balert\(/);
    expect(ACCUEIL).toContain('messageMenu');
  });
});
