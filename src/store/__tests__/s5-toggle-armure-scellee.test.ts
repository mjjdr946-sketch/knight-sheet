/**
 * S5 (QA) — le toggle d'armure sur fiche SCELLÉE ne modifie RIEN.
 * Constat : le toggle modifiait l'état LOCAL sans refus (UI corrompue
 * jusqu'au reload, PUT fantôme). Attendu : refus explicite (false),
 * état INTACT, AUCUN set → le subscriber sync ne déclenche aucun PUT ;
 * déverrouiller → toggle → true (le PUT suit normalement).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useCharacterStore } from '../characterStore';
import { personnageExemple } from '../../data/character';

const store = () => useCharacterStore.getState();

beforeEach(() => {
  useCharacterStore.setState({
    character: { ...structuredClone(personnageExemple), id: 'principal', scelle: true, armureDeployee: true },
    actifId: 'principal',
    autresFiches: {},
  } as never);
});

describe('S5 — toggle armure : garde fiche scellée', () => {
  it('toggle sur fiche scellée → false, armureDeployee INCHANGÉE (aucun PUT)', () => {
    const avant = store().character.armureDeployee;
    const ok = store().basculerArmure(!avant);
    expect(ok).toBe(false);
    expect(store().character.armureDeployee).toBe(avant); // état local INTACT
  });

  it('déverrouiller → toggle → true + état changé (le PUT suit)', () => {
    store().deverrouiller();
    const ok = store().basculerArmure(false);
    expect(ok).toBe(true);
    expect(store().character.armureDeployee).toBe(false);
  });

  it('fiche non scellée : le toggle reste opérationnel (non-régression)', () => {
    useCharacterStore.setState({
      character: { ...store().character, scelle: false },
    } as never);
    const ok = store().basculerArmure(false);
    expect(ok).toBe(true);
    expect(store().character.armureDeployee).toBe(false);
  });
});
