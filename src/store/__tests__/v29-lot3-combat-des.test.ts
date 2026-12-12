/**
 * v29 LOT 3 — Combat + Dés (kit UI/UX, maquette « Visière Tactique Combat »).
 * 1 fix = 1 test : moteur pur étendu (moyenneDegats, odsDesactives) testé
 * réellement + gardes de source des refontes UI (module d'attaque, tiroirs,
 * bottom sheet, stepper, puces OD, toast — jamais alert()).
 */
import { describe, it, expect } from 'vitest';
import { moyenneDegats } from '../../engine/damage';
import { computeAttack } from '../../engine/attaque';
import { reglePourEffet, REGLE_INCONNUE } from '../../data/effets-regles';
import { personnageExemple } from '../../data/character';
import type { Weapon } from '../../types/character';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const COMBAT = (require('fs').readFileSync('app/personnage/combat/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans les commentaires
// eslint-disable-next-line @typescript-eslint/no-require-imports
const DES = (require('fs').readFileSync('app/personnage/des/page.tsx', 'utf8') as string)
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // sans les commentaires

const armeContact = { ...personnageExemple.armes[0], equipee: true } as unknown as Weapon;

describe('LOT 3 — moteur : Moy. X (cartes armes) et puces OD désactivables', () => {
  it('scénario réel : moyenneDegats = 3,5/D6 + bonus fixe (+ Force si contact)', () => {
    const fiche = personnageExemple;
    const moyenne = moyenneDegats(fiche, armeContact);
    // contact → la Force du personnage s'ajoute au fixe (annexe dégâts)
    expect(moyenne).toBe(Math.round(armeContact.degats.nombre * 3.5 + (typeof armeContact.degats.bonus === 'number' ? armeContact.degats.bonus : 0) + fiche.traits.force));
  });

  it('scénario réel : odsDesactives retire les réussites auto du pool', () => {
    const fiche = structuredClone(personnageExemple) as typeof personnageExemple;
    // le personnage d'exemple a des OD sur combat/force (dont une niveau ≥ 1)
    const avec = computeAttack(fiche, armeContact, 'standard', {});
    const sans = computeAttack(fiche, armeContact, 'standard', { odsDesactives: ['combat', 'force'] });
    expect(sans.reussitesAuto).toBe(0);
    expect(avec.reussitesAuto).toBeGreaterThanOrEqual(sans.reussitesAuto);
    // le nombre de dés est inchangé (l'OD n'ajoute que des réussites auto)
    expect(sans.nbDes).toBe(avec.nbDes);
  });

  it('« Touchez un effet = règle » : perce armure / ultraviolence / inconnue', () => {
    const perce = reglePourEffet('perce armure 40');
    expect(perce).not.toBeNull();
    expect(perce!.page).toContain('p.414');
    expect(reglePourEffet('ultraviolence 1')).not.toBeNull();
    expect(reglePourEffet('effet inconnu xyz')).toBeNull();
    expect(REGLE_INCONNUE.page).toContain('annexe 2');
  });
});

describe('LOT 3 — Combat : module d\u2019attaque maquette', () => {
  it('ruban 1 ligne Déf/Réa/Init/CdF + mods du style actif', () => {
    expect(COMBAT).toContain('{st.bonus}{st.malus');
    expect(COMBAT).toContain("{s.label} <b className=\"chiffres text-sm text-white\">{s.valeur}</b>");
    expect(COMBAT).toContain('{st.bonus}{st.malus');
  });

  it('module hud-brackets : Arsenal de déploiement, cartes armes avec Moy. X + badges d\u2019effets cliquables', () => {
    expect(COMBAT).toContain('hud-brackets');
    expect(COMBAT).toContain('Arsenal de déploiement');
    expect(COMBAT).toContain('Touchez un effet = règle');
    expect(COMBAT).toContain('Moy. {moyenneDegats(character, a)}');
    expect(COMBAT).toContain('setRegleOuverte(reglePourEffet(eff) ?? REGLE_INCONNUE)');
  });

  it('style en TIROIR (carte « Changer »), switch opposition pilule, stepper de seuil', () => {
    expect(COMBAT).toContain('onClick={() => setStyleTiroirOuvert(true)}');
    expect(COMBAT).toContain('Changer');
    expect(COMBAT).not.toContain('type="checkbox" checked={avecOpposition}'); // plus de checkbox native
    expect(COMBAT).toContain('role="switch"');
    expect(COMBAT).toContain('memoriserOpposition(Math.max(0, opposition - 1), typeOpposition)');
    expect(COMBAT).not.toContain("value={opposition || ''}"); // plus d'input numérique
  });

  it('puces OD (diode carrée + « +X auto »), POOL TOTAL, CTA chanfreinée « Lancer l\u2019attaque »', () => {
    expect(COMBAT).toContain('h-2.5 w-2.5');
    expect(COMBAT).toContain("+{desactive ? 0 : o.niveau} auto");
    expect(COMBAT).toContain('Pool total :');
    expect(COMBAT).toContain("Lancer l'attaque ({prepPool.nbDes}D + {prepPool.reussitesAuto})");
    expect(COMBAT).toContain('bouton-primaire chanfrein');
  });

  it('résultat en BOTTOM SHEET avec D6 pairs SURLIGNÉS + bloc dégâts lancé/moyenne', () => {
    expect(COMBAT).toContain("Résultat de l'attaque");
    expect(COMBAT).toContain('feuilleResultat');
    expect(COMBAT).toContain("bg-neon-cyan/15 text-neon-cyan"); // dé pair surligné
    expect(COMBAT).toContain('bg-neon-cyan/15 text-neon-cyan'); // dé pair surligné
    expect(COMBAT).toContain('jet ou moyenne basse (p.89)'); // lancé/moyenne
  });

  it('zéro alert() sur la page Combat — TOAST discret partout', () => {
    expect(COMBAT).not.toMatch(/\balert\(/);
    expect(COMBAT).toContain('setToast(');
  });
});

describe('LOT 3 — Dés : favoris en tête, stepper, puces OD (estomper OD 0), secousse', () => {
  it('favoris EN TÊTE — 1 tap recharge base + combo', () => {
    expect(DES).toContain('favorisCombos.map');
    expect(DES).toContain('Favori chargé');
    expect(DES).toContain('changerBase(f.base as TraitId)');
  });

  it('stepper de difficulté − / valeur / + (plus d\u2019input numérique)', () => {
    expect(DES).not.toContain('type="number" min={0} max={12}');
    expect(DES).toContain("setDifficulte((d) => Math.max(0, d - 1))");
    expect(DES).toContain('chiffres w-10 text-center text-xl font-bold');
  });

  it('puces OD : diode carrée, bascule au clic, OD 0 ESTOMPÉE', () => {
    expect(DES).toContain("desactive || niveauOD === 0 ? 'border-zinc-800 text-zinc-600'");
    expect(DES).toContain('+{desactive ? 0 : niveauOD} réussites');
    expect(DES).not.toContain('<input\n                    type="checkbox"');
  });

  it('« Secouer pour lancer » : icône vectorielle Lucide + TOAST, zéro alert()/émoji', () => {
    expect(DES).toContain("import { Vibrate } from 'lucide-react'");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    expect((require('fs').readFileSync('app/personnage/des/page.tsx', 'utf8') as string).replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    expect(DES).not.toMatch(/\balert\(/);
    expect(DES).toContain('Secouer pour lancer');
  });
});
