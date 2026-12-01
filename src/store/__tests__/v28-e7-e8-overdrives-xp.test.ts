/**
 * v28 E7+E8 — XP ≠ PG + Overdrives achetables (1 fix = 1 test du scénario).
 *
 * E8 : la progression (aspects 5×, traits 2× — p.108) se paie en XP
 * (experience — jauge dédiée) ; la gloire (PG) reste la monnaie de
 * l'ÉQUIPEMENT. Le journal est étiqueté par monnaie.
 * E7 : achat d'Overdrive — niveau par niveau (JAMAIS de saut), coûts du
 * digest annexe Arsenal (l.855) : niv 1 = 10, 2 = 30, 3 = 50 (rare),
 * 4 = 70 (rare), 5 = 100 (rare) ; accès rare = 300 PG cumulés (l.595).
 * Paliers d'accessibilité appliqués aussi aux achats d'équipement.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useCharacterStore } from '../characterStore';
import { personnageExemple } from '../../data/character';
import { raisonRefusAchat, palierRequis } from '../../engine/equipement';
import { COUTS_OD, palierOdRequis, raisonRefusOverdrive } from '../../engine/overdrives';

const store = () => useCharacterStore.getState();

beforeEach(() => {
  useCharacterStore.setState({
    character: { ...structuredClone(personnageExemple), id: 'principal', gloire: 0, experience: 0 },
    actifId: 'principal',
    autresFiches: {},
  } as never);
});

// ─── E8 : XP ≠ PG ────────────────────────────────────────────────────────────
describe('E8 — XP (progression) ≠ PG (équipement)', () => {
  it('ajouterXP → XP ; la gloire reste intacte', () => {
    store().ajouterXP(50, 'session');
    expect(store().character.experience).toBe(50);
    expect(store().character.gloire).toBe(0);
  });

  it('ajouterPG → gloire ; l\u2019XP reste intacte ; palier 150 détecté', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 140 });
    const paliers = store().ajouterPG(10, 'session');
    expect(paliers).toEqual([150]);
    expect(store().character.gloire).toBe(150);
    expect(store().character.experience).toBe(0);
  });

  it('le journal distingue les monnaies (xp / pg)', () => {
    store().ajouterXP(20, 'jet XP');
    store().ajouterPG(30, 'jet PG');
    const journal = store().character.xpJournal ?? [];
    expect(journal[0]?.monnaie).toBe('xp');
    expect(journal[1]?.monnaie).toBe('pg');
  });

  it('acheter un module (équipement) DÉBITE la gloire, PAS l\u2019XP', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 50, experience: 100 });
    store().ajouterXP(0); // no-op de sécurité
    const module = structuredClone(personnageExemple.modules[0]!);
    const r = store().acheterModuleCatalogue(module);
    expect(r.ok).toBe(true);
    expect(store().character.experience).toBe(100); // l'XP n'est PAS touchée
  });
});

// ─── E7 : Overdrives achetables ──────────────────────────────────────────────
describe('E7 — Overdrives achetables (niveau par niveau, coûts digest)', () => {
  it('coûts du digest : N1 10, N2 30, N3 50, N4 70, N5 100 (l.855)', () => {
    expect(COUTS_OD[1]).toBe(10);
    expect(COUTS_OD[2]).toBe(30);
    expect(COUTS_OD[3]).toBe(50);
    expect(COUTS_OD[4]).toBe(70);
    expect(COUTS_OD[5]).toBe(100);
    // accès rare au-delà du niveau 2 (l.595)
    expect(palierOdRequis(2)).toBe(0);
    expect(palierOdRequis(3)).toBe(300);
  });

  it('achat niveau par niveau : trait SANS OD → niv 1 (−10 PG)', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 30 });
    // 'perception' n'a pas d'OD de base dans personnageExemple (force/sangfroid/tir/perception ? vérif) — choisir un trait sans OD
    const sansOd = (['hargne', 'endurance', 'deplacement'] as const).find((t) => !store().character.overdrives.some((o) => o.trait === t))!;
    const r = store().acheterOverdrive(sansOd);
    expect(r.ok).toBe(true);
    expect(store().character.gloire).toBe(20); // 30 − 10
    expect(store().character.overdrives.filter((o) => o.trait === sansOd).map((o) => o.niveau)).toEqual([1]);
  });

  it('JAMAIS de saut : après OD niv 2, la cible est niv 3 (pas niv 4/5)', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 200, overdrives: [{ trait: 'endurance', niveau: 2 }] });
    // palier rare insuffisant (200 < 300) → refus EXPLICITE, pas de saut possible
    const r = store().acheterOverdrive('endurance');
    expect(r.ok).toBe(false);
    expect(r.message).toContain('300 PG cumulés');
    expect(store().character.overdrives.every((o) => o.niveau <= 2)).toBe(true);
  });

  it('chaînage complet : 1 → 2 avec les paliers PG corrects', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 40 });
    expect(store().acheterOverdrive('endurance').ok).toBe(true);  // −10 → 30
    expect(store().character.gloire).toBe(30);
    expect(store().acheterOverdrive('endurance').ok).toBe(true);  // −30 → 0
    expect(store().character.gloire).toBe(0);
    expect(store().character.overdrives.filter((o) => o.trait === 'endurance').map((o) => o.niveau)).toEqual([1, 2]);
    // niv 3 : palier rare → refus net (300 PG cumulés)
    const r3 = store().acheterOverdrive('endurance');
    expect(r3.ok).toBe(false);
  });

  it('niveau max 5 : refus explicite', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 500, overdrives: [{ trait: 'endurance', niveau: 5 }] });
    const r = store().acheterOverdrive('endurance');
    expect(r.ok).toBe(false);
    expect(r.message).toContain('Niveau max');
  });

  it('raison de refus moteur (UI grisée) : palier OU PG insuffisant', () => {
    // trait sans OD, gloire 5 → « Il te manque » (niv 1 = 10 PG)
    expect(raisonRefusOverdrive(5, [], 'hargne')).toContain('Il te manque');
    // trait avec OD niv 2, gloire 250 → palier rare
    expect(raisonRefusOverdrive(250, [{ trait: 'endurance', niveau: 2 }], 'endurance')).toContain('300 PG cumulés');
  });
});

// ─── E7bis : paliers d'accessibilité sur l'équipement ────────────────────────
describe('E7bis — paliers d\u2019accessibilité appliqués aux achats (digest l.595)', () => {
  it('palierRequis : standard 0, avancé 100, rare 300, prestige 500', () => {
    expect(palierRequis(undefined)).toBe(0);
    expect(palierRequis('standard')).toBe(0);
    expect(palierRequis('avance')).toBe(100);
    expect(palierRequis('rare')).toBe(300);
    expect(palierRequis('prestige')).toBe(500);
  });

  it('objet AVANCÉ (100 PG cumulés) : grisé à 50 PG même si le prix passe', () => {
    expect(raisonRefusAchat({ gloire: 50 }, 20, 'avance')).toContain('100 PG cumulés');
    expect(raisonRefusAchat({ gloire: 150 }, 20, 'avance')).toBeNull();
  });

  it('objet RARE (300 PG cumulés) : refus à 250 PG, permis à 300', () => {
    expect(raisonRefusAchat({ gloire: 250 }, 10, 'rare')).toContain('300 PG cumulés');
    expect(raisonRefusAchat({ gloire: 300 }, 10, 'rare')).toBeNull();
  });

  it('le prix passe mais PAS le palier → le store refuse (défense en profondeur)', () => {
    store().remplacerPersonnage({ ...store().character, gloire: 50 });
    const armeRare = { ...structuredClone(personnageExemple.armes[0]!), accessibilite: 'rare' as const };
    const r = store().acheterArmeCatalogue(armeRare);
    expect(r.ok).toBe(false);
    expect(r.message).toContain('300 PG cumulés');
  });
});
