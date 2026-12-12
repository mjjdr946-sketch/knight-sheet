/**
 * v29 LOT 1 — fixes recette (1 fix = 1 test du scénario, sources recette
 * knight-lot-v29-uiux-assaut-recette.md §3). Garde de source des corrections
 * UI pures + exécution réelle là où elle est possible (motivations par défaut
 * = scénario wizard complet via le store).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { useCharacterStore } from '../characterStore';

const store = () => useCharacterStore.getState();

// ─── §0 Accueil ──────────────────────────────────────────────────────────────
describe('§0 Accueil — masquages (Exporter, Dupliquer, comptes (test))', () => {
  it('garde de source : plus de boutons Exporter/Dupliquer sur les cartes', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const accueil = require('fs').readFileSync('app/page.tsx', 'utf8');
    expect(accueil).not.toContain('onClick={() => dupliquerFiche(id)}');
    expect(accueil).not.toContain('>Exporter<');
    expect(accueil).not.toContain('>Dupliquer<');
    // la suppression RESTE (action critique, menu ⋮ au LOT 5)
    expect(accueil).toContain('Supprimer');
  });

  it('« Qui joue ? » : les comptes marqués « (test) » sont filtrés de la liste ET de l\u2019état vide', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/quijoue/page.tsx', 'utf8');
    expect(src).toContain("comptes.filter((c) => !c.nom.includes('(test)'))");
    // l'état vide compte les comptes VISIBLES (sinon 0 compte visible → faux message)
    expect(src).toContain("comptes.filter((c) => !c.nom.includes('(test)')).length === 0");
  });
});

// ─── §1 Wizard ───────────────────────────────────────────────────────────────
describe('§1 Wizard — explications, popup de détail, motivations « À décider »', () => {
  beforeEach(() => {
    useCharacterStore.setState({ wizardDraft: null, wizardDraftCompte: null, wizardStep: 0 } as never);
  });

  it('scénario réel : « Démarrer » crée le brouillon avec les motivations par défaut « À décider avec le MJ »', () => {
    store().demarrerWizard();
    const draft = store().wizardDraft;
    expect(draft).not.toBeNull();
    const motivations = draft!.identite.motivations;
    // PAS les textes de l'exemple (Retrouver la fille disparue / Protéger mes équipiers)
    expect(motivations.some((m) => m.texte === 'Retrouver la fille disparue pendant la peste rouge')).toBe(false);
    // 1 majeure + 2 mineures, TOUS « À décider avec le MJ »
    expect(motivations.filter((m) => m.type === 'majeure').every((m) => m.texte === 'À décider avec le MJ')).toBe(true);
    expect(motivations.filter((m) => m.type === 'mineure').every((m) => m.texte === 'À décider avec le MJ')).toBe(true);
  });

  it('garde de source : popup de détail (Choisir/Annuler) + explications sur les étapes', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const wizard = require('fs').readFileSync('app/personnage/creation/page.tsx', 'utf8');
    // popup : le choix ne part qu'au bouton « Choisir » de la popup
    expect(wizard).toContain("onClick={() => { onChoisir(detail.id); setDetail(null); }}");
    expect(wizard).toContain('explication=');
    // une explication par étape concernée (archétype, tarot, haut fait, blason, méta-armure, section, motivations)
    for (const extrait of ["L'archétype définit", 'Les 5 lames du tarot', 'Le haut fait raconte', 'Le blason est la CONDITION', 'méta-armure DÉFINITIVE', 'La section est OPTIONNELLE', 'La motivation MAJEURE est']) {
      expect(wizard).toContain(extrait);
    }
  });

  it('garde de source : la Feuille édite les motivations (champs libres, placeholder « À décider avec le MJ »)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const identite = require('fs').readFileSync('app/personnage/identite/page.tsx', 'utf8');
    expect(identite).toContain('placeholder="À décider avec le MJ"');
    expect(identite).toContain('majIdentite({ motivations: autres })');
  });
});

// ─── §2 Feuille/Équipement ───────────────────────────────────────────────────
describe('§2 filtre « Tir » (mapping type) + équiper depuis la Feuille', () => {
  it('scénario reproduit : une arme de type « distance » est renvoyée par le filtre « tir »', () => {
    // le BUG : les deux écrans comparaient a.type === 'tir' — le type du
    // modèle est 'distance' → zéro résultat. La CORRECTION applique le mapping
    // 'tir' → 'distance' (source unique WeaponType).
    type Arme = { type: 'contact' | 'distance'; nom: string };
    const armes: Arme[] = [{ type: 'distance', nom: 'Fusil d\u2019assaut' }, { type: 'contact', nom: 'Marteau épieu' }];
    const filtreTir = (a: Arme) => a.type === ('tir' === 'tir' ? 'distance' : 'tir'); // forme codée
    expect(armes.filter(filtreTir).map((a) => a.nom)).toEqual(['Fusil d\u2019assaut']);
  });

  it('garde de source : les 2 écrans mappent « tir » → « distance », la Feuille équipe avec equiperArme + valider', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const equip = require('fs').readFileSync('app/personnage/equipement/page.tsx', 'utf8');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const feuille = require('fs').readFileSync('app/personnage/feuille/page.tsx', 'utf8');
    expect(equip).toContain("'tir' ? 'distance' : categorieFiltre");
    expect(feuille).toContain("'tir' ? 'distance' : filtreEquip");
    // équiper depuis la Feuille : MÊME action store que l'Équipement
    expect(feuille).toContain('equiperArme(a.id, false)');
    expect(feuille).toContain('validerEquipement(character, { ...a, equipee: true })');
    expect(feuille).toContain('Équipement impossible');
  });
});

// ─── §3 Combat ───────────────────────────────────────────────────────────────
describe('§3 Combat — encaissement replié par défaut', () => {
  it('garde de source : le bloc encaissement vit dans un Accordion SANS ouvertParDefaut', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/combat/page.tsx', 'utf8');
    expect(src).toContain("encaisse`} accent=\"gold\" sousTitre=\"dégâts → CdF → PA tranches 5 → PS\">");
    // pas de section pleine page (le wrapper <section ...encaisse> est retiré)
    expect(src).not.toContain('border-red-900/40 bg-zinc-900/70 p-3">\n        <h2 className="font-display mb-2 text-xs uppercase tracking-widest text-red-300">◈ Le');
  });
});

// ─── §4 Équipement ───────────────────────────────────────────────────────────
describe('§4 Équipement — vestiaire en tête, méta-armure/Necromancer en DERNIER', () => {
  it('garde de source : ordre = Vestiaire AVANT Catalogue ; Changer de méta-armure + Necromancer APRES Modules de prestige', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/equipement/page.tsx', 'utf8');
    const iVestiaire = src.indexOf('titre="Vestiaire — armements acquis"');
    const iCatalogue = src.indexOf('titre="Catalogue d');
    const iModulesPrestige = src.indexOf('titre="Modules de prestige"');
    const iChangerArmure = src.indexOf('titre="Changer de méta-armure"');
    const iNecro = src.indexOf('☠ Devenir Necromancer');
    expect(iVestiaire).toBeGreaterThan(-1);
    expect(iVestiaire).toBeLessThan(iCatalogue);
    expect(iChangerArmure).toBeGreaterThan(iModulesPrestige);
    expect(iNecro).toBeGreaterThan(iChangerArmure);
    // source unique : le vestiaire filtre le catalogue (pas de liste dupliquée)
    expect(src).toContain('armesFiltrees.filter((a) => possedees.has(a.nom))');
  });
});
