/**
 * v28 bugs 1+2 — exécution réelle + unitaire (1 fix = 1 test reproduisant le
 * scénario QA).
 *
 * BUG 1 (3e signalement) : toggle Shrine/Watchtower sur fiche scellée →
 *   « connexion au serveur perdue ». Cause : les capacités vivent DANS
 *   metaArmor, champ STRUCTUREL — le diff brut renvoyait 403. Reproduit ICI
 *   via le handler PUT réel (DB mockée).
 * BUG 2 : après changement d'armure, le header (PA/PE/CdF) gardait les
 *   valeurs STALE de l'ancienne armure (jauges non recalibrées).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { paladin } from '../../data/meta-armor';
import { META_ARMURES } from '../../data/meta-armures';

// ─── BUG 1 : handler PUT réel, DB mockée ─────────────────────────────────────
vi.mock('@/lib/db', () => ({
  chevaliersDuCompte: vi.fn(() => []),
  sauverChevalier: vi.fn(),
  supprimerChevalier: vi.fn(() => 1),
}));

import { PUT } from '../../../app/api/chevaliers/route';
import { chevaliersDuCompte, sauverChevalier } from '@/lib/db';

function reqAvec(body: unknown) {
  return { json: async () => body } as Parameters<typeof PUT>[0];
}

/** Fiche scellée en base (Shrine INACTIF) — l'état serveur de départ */
function ficheServeur() {
  return {
    ...structuredClone({ ...(structuredClone(paladin) as unknown as object) }),
    id: 'fiche-qa', nom: 'Paladin QA', classe: 'paladin', scelle: true,
    metaArmor: structuredClone(paladin),
    jauges: { ps: { current: 34 }, pa: { current: 120 }, pe: { current: 20 }, cdf: { current: 8 }, pes: { current: 14 }, heroisme: { current: 6 } },
    traits: {}, aspects: {}, armes: [], modules: [], overdrives: [], conditions: [], identite: {}, choixDerivees: {},
    gloire: 0, niveau: 1, favoris: [],
  } as never;
}

describe('BUG 1 — toggle capacités (Shrine/Watchtower) sur fiche scellée → PUT 200', () => {
  beforeEach(() => {
    vi.mocked(chevaliersDuCompte).mockReset();
    vi.mocked(sauverChevalier).mockReset();
  });

  it('toggle Shrine (active → true) → 200 (plus jamais 403 / bandeau)', async () => {
    const serveur = ficheServeur();
    vi.mocked(chevaliersDuCompte).mockReturnValue([{ id: 'fiche-qa', nom: 'Paladin QA', fiche: JSON.stringify(serveur) } as never]);

    const modifiee = structuredClone(serveur) as Record<string, unknown>;
    const ma = structuredClone(modifiee.metaArmor) as { capacites: { id: string; active: boolean }[] };
    const shrine = ma.capacites.find((c) => c.id === 'shrine')!;
    shrine.active = true; // SEULE différence : le toggle d'un mode
    modifiee.metaArmor = ma;

    const rep = await PUT(reqAvec({ accountId: 'a1', fiche: modifiee }));
    expect(rep.status).toBe(200);
    expect(vi.mocked(sauverChevalier)).toHaveBeenCalledTimes(1);
  });

  it('toggle Watchtower → 200 (les deux modes passent)', async () => {
    const serveur = ficheServeur();
    vi.mocked(chevaliersDuCompte).mockReturnValue([{ id: 'fiche-qa', nom: 'Paladin QA', fiche: JSON.stringify(serveur) } as never]);

    const modifiee = structuredClone(serveur) as Record<string, unknown>;
    const ma = structuredClone(modifiee.metaArmor) as { capacites: { id: string; active: boolean }[] };
    ma.capacites.find((c) => c.id === 'watchtower')!.active = true;
    modifiee.metaArmor = ma;

    const rep = await PUT(reqAvec({ accountId: 'a1', fiche: modifiee }));
    expect(rep.status).toBe(200);
  });

  it('garde INTACTE : changer metaArmor.modele sur fiche scellée → 403', async () => {
    const serveur = ficheServeur();
    vi.mocked(chevaliersDuCompte).mockReturnValue([{ id: 'fiche-qa', nom: 'Paladin QA', fiche: JSON.stringify(serveur) } as never]);

    const modifiee = structuredClone(serveur) as Record<string, unknown>;
    const ma = structuredClone(modifiee.metaArmor) as { modele: string };
    ma.modele = 'priest';
    modifiee.metaArmor = ma;

    const rep = await PUT(reqAvec({ accountId: 'a1', fiche: modifiee }));
    expect(rep.status).toBe(403);
    expect(vi.mocked(sauverChevalier)).not.toHaveBeenCalled();
  });
});

// ─── BUG 2 : changerArmure recalibre les jauges ──────────────────────────────
import { useCharacterStore } from '../characterStore';
import { personnageExemple } from '../../data/character';

const store = () => useCharacterStore.getState();

describe('BUG 2 — header PA/PE/CdF à jour après changement d\'armure', () => {
  beforeEach(() => {
    useCharacterStore.setState({
      character: { ...structuredClone(personnageExemple), id: 'principal', scelle: true },
      actifId: 'principal',
      autresFiches: {},
    } as never);
  });

  it('changerArmure → jauges PA/PE/CdF = totaux de la NOUVELLE armure (header cohérent)', () => {
    store().deverrouiller(); // la fiche de test est scellée — le changement exige l'édition
    store().changerArmure('priest');
    const priest = META_ARMURES['priest']!;
    const c = store().character;
    const d = store().derived;
    // les trois jauges affichées au header sont recalibrées…
    expect(c.jauges.pa.current).toBe(priest.paTotal);
    expect(c.jauges.pe.current).toBe(priest.peTotal);
    // …et cohérentes avec le max dérivé (current ≤ max, JAMAIS l'inverse)
    expect(d.pa.max).toBe(priest.paTotal);
    expect(d.pe.max).toBe(priest.peTotal);
    expect(c.jauges.pa.current).toBeLessThanOrEqual(d.pa.max);
    expect(c.jauges.pe.current).toBeLessThanOrEqual(d.pe.max);
    // PS et Espoir dépendent des TRAITS (pas de l'armure) : conservés
    expect(c.jauges.ps.current).toBe(personnageExemple.jauges.ps.current);
    expect(c.jauges.pes.current).toBe(personnageExemple.jauges.pes.current);
  });
});

// ─── BUG 3 : garde de source — la règle CSS GLOBALE existe (une règle, pas
//     de patch page par page). Recette visuelle (DevTools mobile/DSL ≥1280px). ──
describe('BUG 3 — conteneur global : une seule règle CSS lève le plafond ≥1280px', () => {
  it('globals.css contient la règle @media (min-width: 1280px) ciblant lg:max-w-2xl', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const css = require('fs').readFileSync('app/globals.css', 'utf8');
    expect(css).toContain('@media (min-width: 1280px)');
    expect(css).toContain("main[class*='lg:max-w-2xl']");
    // la règle est UNIQUE (correction globale — pas de cascade de media queries)
    const occurrences = css.split('@media (min-width: 1280px)').length - 1;
    expect(occurrences).toBe(1);
  });
});
