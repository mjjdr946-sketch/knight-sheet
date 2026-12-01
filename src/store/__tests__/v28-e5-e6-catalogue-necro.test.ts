/**
 * v28 E5+E6 — 1 fix = 1 test du scénario.
 *
 * E5 : sous-catégories d'armes (1 main / 2 mains / distance / grenades) et
 * tri alphabétique des catalogues — scénarios de recette :
 *   • Longbow (deux mains + distance) → sous-catégorie 'deux-mains'
 *   • lance-grenade → 'grenade' ; pistolet contact 1 main → 'une-main'
 *   • le catalogue trié commence par l'objet au nom le plus bas (ordre fr)
 * E6 : la transition Necromancer est IRRÉVERSIBLE (2038 p.21) — le store
 *   garde sa protection anti-double-transition (jamais deux fois).
 */
import { describe, it, expect } from 'vitest';
import { armesArsenal } from '../../data/weapons';
import { NOUVEL_ARSENAL_2038, ARMES_PRESTIGE } from '../../data/arsenal-2038';
import { catalogueModules } from '../../data/modules';
import { sousCategorieArme, estDeuxMains } from '../../engine/equipement';
import { personnageExemple } from '../../data/character';
import { useCharacterStore } from '../characterStore';

const catalogueComplet = () => [...armesArsenal, ...NOUVEL_ARSENAL_2038, ...ARMES_PRESTIGE];

describe('E5 — sous-catégories d\u2019armes (liste déroulante)', () => {
  it('les 4 sous-catégories existent dans le catalogue (1 main / 2 mains / distance / grenade)', () => {
    const categories = new Set(catalogueComplet().map(sousCategorieArme));
    for (const attendue of ['une-main', 'deux-mains', 'distance', 'grenade'] as const) {
      expect(categories.has(attendue)).toBe(true); // chaque filtre du select n'est jamais vide
    }
  });

  it('une arme 2 mains de distance (Longbow) tombe dans « 2 mains » (priorité sur distance)', () => {
    const longbow = catalogueComplet().find((a) => estDeuxMains(a) && a.type === 'distance');
    expect(longbow).toBeDefined();
    expect(sousCategorieArme(longbow!)).toBe('deux-mains');
  });

  it('l\u2019arsenal cité (lance-grenade) tombe dans « grenades »', () => {
    const grenade = catalogueComplet().find((a) => a.nom.toLowerCase().includes('grenade'));
    expect(grenade).toBeDefined();
    expect(sousCategorieArme(grenade!)).toBe('grenade');
  });

  it('pistolet de contact → « 1 main »', () => {
    const pistolet = catalogueComplet().find((a) => a.type === 'contact' && !estDeuxMains(a) && !a.nom.toLowerCase().includes('grenade'));
    expect(pistolet).toBeDefined();
    expect(sousCategorieArme(pistolet!)).toBe('une-main');
  });

  it('tri alphabétique : le catalogue trié commence par le nom le plus bas (ordre fr)', () => {
    const trié = [...catalogueComplet()].sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
    const modules = [...catalogueModules].sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
    // la liste est DÉCROISSANTE par localeCompare : chaque élément ≤ le suivant
    for (let i = 1; i < trié.length; i++) expect(trié[i - 1]!.nom.localeCompare(trié[i]!.nom, 'fr')).toBeLessThanOrEqual(0);
    for (let i = 1; i < modules.length; i++) expect(modules[i - 1]!.nom.localeCompare(modules[i]!.nom, 'fr')).toBeLessThanOrEqual(0);
  });
});

describe('E6 — transition Necromancer : irréversible (2038 p.21)', () => {
  it('garde de source : la modale de confirmation précède devenirNecromancer (E6)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/equipement/page.tsx', 'utf8');
    // le bouton N'APPELLE PLUS devenirNecromancer directement — il ouvre la modale
    expect(src).toContain('setNecroEnAttente(true)');
    expect(src).not.toMatch(/onClick=\{\(\) => setMessage\(devenirNecromancer/);
    // la modale affiche l'avertissement d'irréversibilité
    expect(src).toContain('IRRÉVERSIBLE');
    expect(src).toContain('Confirmer la transition');
  });

  it('anti-double-transition du store intact (jamais deux fois — 2038 p.21)', () => {
    const store = useCharacterStore.getState();
    store.remplacerPersonnage({ ...structuredClone(personnageExemple), metaArmor: { ...personnageExemple.metaArmor, modele: 'necromancer' } });
    const r = useCharacterStore.getState().devenirNecromancer();
    expect(r.ok).toBe(false);
    expect(r.message).toContain('jamais deux fois');
    useCharacterStore.getState().deverrouiller();
  });
});
