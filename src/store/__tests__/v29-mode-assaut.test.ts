/**
 * v29 — PAGE « MODE ASSAUT » (règles maison NunnuN, brief §4).
 * Les 3 DÉCISIONS MJ tranchées ont chacune leur test du scénario réel :
 * — seuil 2 coches : conditions EN OU (Moy. ≥ 25 OU 3+ excédentaires) ;
 * — contrepartie de horde : CHOIX DU JOUEUR (taxe PA ou 2 PE) ;
 * — pas d'action mineure : règle documentée dans la microcopie.
 * Le moteur est PUR — coches, immunité des lourds, effets simplifiés.
 */
import { describe, it, expect } from 'vitest';
import { touchesVersCoches, detecterEffetsAssaut, degatsHorde, COCHES_PAR_TYPE, SEUIL_DEUX_COCHES, PE_ESQUIVE, TAXE_BOSS_PA, MINUTES_ASSAUT } from '../../engine/assaut';
import { libellePorte, ZONES_ASSAUT, INCIDENTS_ASSAUT } from '../../data/assaut';
import { personnageExemple } from '../../data/character';
import type { Weapon } from '../../types/character';

// arme SANS effet particulier (l'exemple porte déjà « Perce armure 40 »)
const base = { ...personnageExemple.armes[0], effets: [], equipee: true } as unknown as Weapon;

describe('Mode Assaut — touches → coches (gestion de masse)', () => {
  it('touche standard = 1 coche ; immunité du LOURD sans perce-armure', () => {
    const r = touchesVersCoches(10, 0, base, personnageExemple, { cibleLourde: true });
    expect(r.coches).toBe(1);
    expect(r.raison.some((x) => x.includes('immunité'))).toBe(true);
  });

  it('DÉCISION MJ — +1 coche en OU : Moy. ≥ 25 OU 3+ excédentaires OU effet lourd', () => {
    // Moy ≥ 25 suffit
    const a = touchesVersCoches(SEUIL_DEUX_COCHES, 0, base, personnageExemple, {});
    expect(a.coches).toBe(2);
    // 3+ excédentaires suffit (même avec faible moyenne)
    const b = touchesVersCoches(8, 3, base, personnageExemple, {});
    expect(b.coches).toBe(2);
    // effet lourd de l'arme suffit
    const armeLourde = { ...base, effets: [...base.effets, 'Lourd'] } as unknown as Weapon;
    const c = touchesVersCoches(8, 0, armeLourde, personnageExemple, {});
    expect(c.coches).toBe(2);
    // en dessous des deux conditions → 1 seule coche
    const d = touchesVersCoches(SEUIL_DEUX_COCHES - 1, 2, base, personnageExemple, {});
    expect(d.coches).toBe(1);
  });

  it('kit — perce-armure : ignore l\u2019immunité des lourds ; dispersion → sbire voisin ; choc → pas de riposte', () => {
    const perce = { ...base, effets: [...base.effets, 'perce armure 40'] } as unknown as Weapon;
    const r = touchesVersCoches(SEUIL_DEUX_COCHES, 0, perce, personnageExemple, { cibleLourde: true });
    expect(r.coches).toBe(2); // bonus appliqué au lourd grâce au perce-armure
    expect(detecterEffetsAssaut(perce).perceArmure).toBe(true);
    const dispersion = { ...base, effets: ['dispersion 2'] } as unknown as Weapon;
    expect(detecterEffetsAssaut(dispersion).dispersionOuUltraviolence).toBe(true);
    const choc = { ...base, effets: ['choc 1'] } as unknown as Weapon;
    expect(detecterEffetsAssaut(choc).chocOuParasitage).toBe(true);
  });
});

describe('Mode Assaut — taxe de horde + zoom boss (décisions MJ)', () => {
  it('CHOIX DU JOUEUR : taxe = 1 dégât fixe par cible debout, esquive = 2 PE', () => {
    expect(degatsHorde(0)).toBe(0);
    expect(degatsHorde(3)).toBe(3);
    expect(PE_ESQUIVE).toBe(2);
  });

  it('zoom boss : danger passif −5 PA par minute ; horloge 5 minutes, coches sbire/moyen/lourd', () => {
    expect(TAXE_BOSS_PA).toBe(5);
    expect(MINUTES_ASSAUT).toBe(5);
    expect(COCHES_PAR_TYPE.sbire).toBe(1);
    expect(COCHES_PAR_TYPE.moyen).toBe(2);
    expect(COCHES_PAR_TYPE.lourd).toBe(3);
  });
});

describe('Mode Assaut — zones + horloge (équivalent numérique du Velleda)', () => {
  it('5 zones interconnectées ; portées : même zone = contact, adjacente = moyenne, 2 = longue, 3+ = lointaine', () => {
    expect(ZONES_ASSAUT).toHaveLength(5);
    // parcours du GRAPHE (fix devops) : Barbican → Cour (adjacente = moyenne),
    // Barbican → Chapelle (2 zones = longue), Écuries → Donjon (3 = lointaine)
    expect(libellePorte('barbican', 'barbican')).toBe('contact');
    expect(libellePorte('barbican', 'cour')).toBe('moyenne');
    expect(libellePorte('barbican', 'chapelle')).toBe('longue');
    expect(libellePorte('ecuries', 'donjon')).toBe('lointaine');
  });

  it('horloge d\u2019incidents : 1 minute = 1 incident majeur (dilemmes maison)', () => {
    expect(INCIDENTS_ASSAUT.length).toBeGreaterThanOrEqual(5);
    expect(INCIDENTS_ASSAUT[0]!.dilemme.length).toBeGreaterThan(10);
  });
});
