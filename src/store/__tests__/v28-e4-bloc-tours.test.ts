/**
 * v28 E4 — le bloc « tours » est retiré de Combat (1 fix = 1 test du scénario).
 * • Garde de source : plus AUCUN bouton « Tour suivant » ni compteur de tour
 *   visible sur la page Combat ; la Carte du destin (p.96-97) reste présente.
 * • Non-régression : le suivi interne du store reste opérationnel
 *   (passerAuTourSuivant existe — testé ici) et Reset combat re-arme le
 *   1er tir gratuit de Watchtower (tirsCeTour = 0).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useCharacterStore } from '../characterStore';
import { personnageExemple } from '../../data/character';

const store = () => useCharacterStore.getState();

beforeEach(() => {
  useCharacterStore.setState({
    character: { ...structuredClone(personnageExemple), id: 'principal', scelle: false },
    actifId: 'principal',
    autresFiches: {},
    combatSession: { opposition: 0, typeOpposition: 'contact', historique: [], tour: 1, tirsCeTour: 0, contactsDepenses: 0 },
  } as never);
});

describe('E4 — bloc « tours » retiré de Combat', () => {
  it('garde de source : plus de « Tour suivant » / compteur de tour, Carte du destin conservée', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/combat/page.tsx', 'utf8');
    expect(src).not.toContain('Tour suivant'); // le bloc UI « tours » est supprimé
    expect(src).not.toContain('s.combatSession.tour'); // aucun compteur de tour affiché
    expect(src).toContain('Carte du destin'); // l'héroïsme rapide reste (p.96-97)
  });

  it('non-régression store : passerAuTourSuivant reset tirsCeTour (Watchtower FAQ p.455)', () => {
    useCharacterStore.setState((s) => ({ combatSession: { ...s.combatSession, tirsCeTour: 3 } }) as never);
    store().passerAuTourSuivant();
    expect(store().combatSession.tirsCeTour).toBe(0);
    expect(store().combatSession.tour).toBe(2);
  });

  it('Reset combat re-arme le 1er tir gratuit de Watchtower (tirsCeTour = 0)', () => {
    useCharacterStore.setState((s) => ({ combatSession: { ...s.combatSession, tirsCeTour: 3 } }) as never);
    store().resetCombat();
    expect(store().combatSession.tirsCeTour).toBe(0);
  });
});
