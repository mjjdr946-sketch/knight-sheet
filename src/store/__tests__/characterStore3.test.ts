/**
 * Tests store itération 4 — favoris + slots de personnages (prompt v6).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { useCharacterStore, SCHEMA_VERSION } from '../characterStore';
import { personnageExemple } from '../../data/character';
import { computeDerived } from '../../engine/stats';

beforeEach(() => {
  const character = structuredClone(personnageExemple);
  useCharacterStore.setState({
    character,
    derived: computeDerived(character),
    actifId: 'principal',
    autresFiches: {},
    combatSession: { opposition: 0, typeOpposition: 'contact', historique: [], tour: 1, tirsCeTour: 0, contactsDepenses: 0 },
  });
});

const S = () => useCharacterStore.getState();

describe('Favoris — prompt v6 §3', () => {
  it('bascule un favori : ajout puis retrait', () => {
    S().basculerFavori('arme:marteau-epieu');
    expect(S().character.favoris).toContain('arme:marteau-epieu');
    S().basculerFavori('arme:marteau-epieu');
    expect(S().character.favoris).not.toContain('arme:marteau-epieu');
  });

  it('les favoris sont par personnage (stockés dans Character)', () => {
    S().basculerFavori('style:agressif');
    expect(S().character.favoris).toEqual(['style:agressif']);
  });
});

describe('Slots de personnages — prompt v6 §2', () => {
  it('créer une fiche : ajoutée aux autres, pas active', () => {
    const id = S().creerFiche('Gauvain');
    expect(id).toBeTruthy();
    expect(S().autresFiches[id]?.nom).toBe('Gauvain');
    expect(S().actifId).toBe('principal');
    expect(S().character.nom).toBe('Seraphine « Ambre » Vasseur'); // inchangé
  });

  it('charger une fiche : sauvegarde l\u2019active et charge la cible', () => {
    const id = S().creerFiche('Gauvain');
    S().reglerJauge('ps', 5); // mutation de l'active
    S().chargerFiche(id);
    expect(S().actifId).toBe(id);
    expect(S().character.nom).toBe('Gauvain');
    // l'ancienne active a été sauvegardée avec ses jauges
    const ancienne = S().autresFiches['principal'];
    expect(ancienne?.jauges.ps.current).toBe(5);
  });

  it('dupliquer une fiche', () => {
    const id = S().creerFiche('Gauvain');
    const copie = S().dupliquerFiche(id);
    expect(copie).toBeTruthy();
    expect(S().autresFiches[copie!]?.nom).toBe('Gauvain (copie)');
  });

  it('supprimer une fiche non active', () => {
    const id = S().creerFiche('Gauvain');
    S().supprimerFiche(id);
    expect(S().autresFiches[id]).toBeUndefined();
  });

  it('supprimer la fiche active : bascule sur la première autre', () => {
    const id = S().creerFiche('Gauvain');
    S().supprimerFiche('principal');
    expect(S().actifId).toBe(id);
    expect(S().character.nom).toBe('Gauvain');
  });

  it('v9 (bug 4) : supprimer la dernière fiche → état « aucune fiche » propre', () => {
    S().supprimerFiche('principal');
    expect(S().actifId).toBeNull();
    expect(S().character.id).toBe('aucune'); // fiche vierge : pas de crash
    // le store redevient utilisable : créer une nouvelle fiche
    const id = S().creerFiche('Rebond');
    expect(S().actifId).toBeNull(); // creerFiche ajoute sans toucher l'active
    S().chargerFiche(id);
    expect(S().actifId).toBe(id);
  });

  it('SCHEMA_VERSION = 4 (slots)', () => {
    expect(SCHEMA_VERSION).toBe(4);
  });
});

import { META_ARMURES } from '../../data/meta-armures';

describe('v8 : XP / scellement / Goliath store', () => {
  it('ajouterPG cumule la gloire et détecte les paliers 150/200/250 (E8 : paliers = PG)', () => {
    const s = useCharacterStore.getState();
    s.remplacerPersonnage({ ...s.character, gloire: 140 });
    const paliers = useCharacterStore.getState().ajouterPG(20, 'test');
    expect(paliers).toEqual([150]);
    expect(useCharacterStore.getState().character.gloire).toBe(160);
    expect(useCharacterStore.getState().character.xpJournal?.[0]?.paliers).toEqual([150]);
    useCharacterStore.getState().deverrouiller();
  });

  it('ajouterXP alimente la jauge XP sans toucher la gloire (E8 : XP ≠ PG)', () => {
    const s = useCharacterStore.getState();
    s.remplacerPersonnage({ ...s.character, gloire: 100, experience: 0 });
    useCharacterStore.getState().ajouterXP(25, 'test');
    expect(useCharacterStore.getState().character.experience).toBe(25);
    expect(useCharacterStore.getState().character.gloire).toBe(100);
    useCharacterStore.getState().deverrouiller();
  });

  it('sceller/deverrouiller bascule le verrou', () => {
    useCharacterStore.getState().sceller();
    expect(useCharacterStore.getState().character.scelle).toBe(true);
    useCharacterStore.getState().deverrouiller();
    expect(useCharacterStore.getState().character.scelle).toBe(false);
  });

  it('activerGoliath : 3 m = 6 PE dépensés, mètres stockés', () => {
    const s = useCharacterStore.getState();
    const peAvant = s.character.jauges.pe.current;
    const r = useCharacterStore.getState().activerGoliath(3);
    expect(r.ok).toBe(true);
    const apres = useCharacterStore.getState();
    expect(apres.character.goliathMetres ?? 0).toBe(3);
    expect(apres.character.jauges.pe.current).toBe(peAvant - 6);
    useCharacterStore.getState().activerGoliath(0);
  });

  it('les 9 méta-armures ont un profil chiffré non nul', () => {
    for (const [id, m] of Object.entries(META_ARMURES)) {
      expect(m.paTotal, id).toBeGreaterThan(0);
      expect(m.peTotal, id).toBeGreaterThan(0);
      expect(m.cdfTotal, id).toBeGreaterThan(0);
    }
  });
});
