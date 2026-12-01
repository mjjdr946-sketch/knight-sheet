/**
 * v28 — micro-fix cosmétique (retour recette NunnuN, 2 KO) :
 * 1. journal « +-6 PG » → signe SANS doublon (−6 affiché tel quel, +6 gardé) ;
 * 2. libellés des dropdowns traits/aspects « 4 PG » → XP (le débit de la
 *    progression est en XP depuis E8 — la gloire ne paie QUE l'équipement).
 * Garde de source (UI pure — le store affiche déjà XP dans ses messages).
 */
import { describe, it, expect } from 'vitest';

describe('micro-fix cosmétique — journal + libellés de progression', () => {
  it('journal : signe sans doublon (points négatifs affichés tels quels, monnaie étiquetée)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/feuille/page.tsx', 'utf8');
    // le '+' n'est préfixé QUE pour les points >= 0 — jamais « +-6 »
    expect(src).toContain("{j.points >= 0 ? '+' : ''}{j.points}");
    expect(src).not.toContain("=== 'xp' ? '+' : '+'");
  });

  it('dropdowns traits : coûts/remboursements étiquetés XP (plus « PG »)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/attributs/page.tsx', 'utf8');
    expect(src).toContain('coutEvolutionTrait(v)} XP)');
    expect(src).toContain('coutEvolutionTrait(actuel)} XP)');
    expect(src).not.toContain('coutEvolutionTrait(v)} PG)');
    expect(src).not.toContain('coutEvolutionTrait(actuel)} PG)');
  });

  it('dropdowns aspects : libellé brut « {v} PG » disparu, coûts en XP', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/attributs/page.tsx', 'utf8');
    expect(src).toContain('coutEvolutionAspect(v)} XP)');
    expect(src).toContain('coutEvolutionAspect(character.aspects[aspect.id])} XP)');
    // le libellé brut « {v} PG » de l'option aspect est supprimé
    expect(src).not.toMatch(/\{v\} PG\{v === character\.aspects/);
  });
});
