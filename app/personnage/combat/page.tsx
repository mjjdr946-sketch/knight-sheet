'use client';

/**
 * Page Combat — simulateur de duel (prompt v5, onglet ⚔).
 * Mode « attaque » : jet p.76-89 (dés = base + combo, paire = réussite,
 * OD = réussites auto, styles) contre une opposition saisie (valeur MJ).
 * Mode « encaisser » : résolution de dégâts subis (reprise it. 1-2).
 * AUCUN calcul dans le composant : préparation et jets via le moteur.
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import Accordion from '../../../components/ui/Accordion';
import PanneauAdversaire from '../panneau-adversaire';
import PanneauEnvironnement from '../panneau-environnement';
import CapacitesClasse from '../capacites-classe';
import ResultatAnime, { useCinematique } from '../../../components/ui/ResultatAnime';
import { useCharacterStore } from '@/store/characterStore';
import { STYLES_COMBAT } from '../../../src/engine/combat';
import { seuilEffectif } from '../../../src/engine/pnj';
import { computeAttack, desDegatsTouche, type PreparationAttaque } from '../../../src/engine/attaque';
import { jetComplet, jetDegats, relanceExploit, touche, type JetComplet } from '../../../src/engine/dice';
import { formaterProfil } from '../../../src/utils/format';
import { moyenneDegats } from '../../../src/engine/damage';
import { reglePourEffet, REGLE_INCONNUE } from '@/data/effets-regles';
import Toast from '../../../components/ui/Toast';
import { Zap, X, Skull } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { LIBELLES_TRAITS, LIBELLES_ASPECTS, groupesTriParAspect } from '@/data/traits';
import type { DamageResult } from '../../../src/engine/damage';
import type { TraitId, Weapon, SlotZone } from '@/types/character';

/** Zones de slots (affichage v27 §3 — la partie Méta-Armure reste en Combat) */
const ZONES: { id: SlotZone; nom: string }[] = [
  { id: 'tete', nom: 'Tête' },
  { id: 'torse', nom: 'Torse' },
  { id: 'brasGauche', nom: 'Bras G' },
  { id: 'brasDroit', nom: 'Bras D' },
  { id: 'jambeGauche', nom: 'Jambe G' },
  { id: 'jambeDroite', nom: 'Jambe D' },
];

export default function CombatPage() {
  const router = useRouter();
  const character = useCharacterStore((s) => s.character);
  // IT. 20 §1 : le libellé de classe vient de la méta-armure RÉELLE (jamais codé en dur)
  const libelleClasse = character.metaArmor.modele.charAt(0).toUpperCase() + character.metaArmor.modele.slice(1);
  const derived = useCharacterStore((s) => s.derived);
  const declarerStyle = useCharacterStore((s) => s.declarerStyle);
  const subirDegats = useCharacterStore((s) => s.subirDegats);
  const basculerArmure = useCharacterStore((s) => s.basculerArmure);
  const resetCombat = useCharacterStore((s) => s.resetCombat);
  const tirerBlessureAgonie = useCharacterStore((s) => s.tirerBlessureAgonie);
  const depenserPEUsage = useCharacterStore((s) => s.depenserPEUsage);
  // v27 §3 : capacités d'armure — actions store branchées sur Combat (S3/S4/S5)
  const activerCapacite = useCharacterStore((s) => s.activerCapacite);
  const payerMaintenanceShrine = useCharacterStore((s) => s.payerMaintenanceShrine);
  const activerGoliath = useCharacterStore((s) => s.activerGoliath);
  const activerModule = useCharacterStore((s) => s.activerModule);
  const [goliathMetres, setGoliathMetres] = useState(0);
  const [messageCapacite, setMessageCapacite] = useState('');
  // S5 (QA) : refus explicite du toggle armure sur fiche scellée
  const [messageArmure, setMessageArmure] = useState('');
  // Session de combat : opposition mémorisée + historique (persistés)
  const opposition = useCharacterStore((s) => s.combatSession.opposition);
  const typeOpposition = useCharacterStore((s) => s.combatSession.typeOpposition);
  const historique = useCharacterStore((s) => s.combatSession.historique);
  const memoriserOpposition = useCharacterStore((s) => s.memoriserOpposition);
  const journaliserJet = useCharacterStore((s) => s.journaliserJet);
  const basculerFavori = useCharacterStore((s) => s.basculerFavori);
  const utiliserHeroisme = useCharacterStore((s) => s.utiliserHeroisme);
  const testerEspoir = useCharacterStore((s) => s.testerEspoir);
  const favoris = character.favoris ?? [];
  const favorisArmes = favoris.filter((f) => f.startsWith('arme:')).map((f) => f.slice(5));
  const favorisCombos = favoris.filter((f) => f.startsWith('combo:')).map((f) => f.slice(6));

  // Jet libre (prompt v6 §1) : pas d'opposition — le joueur compare lui-même
  // Prompt v10 §2 : contrôle « Jet avec opposition » COCHÉ par défaut (sens inversé it. 9)
  // CORRECTIF it.10 §0.1 : décochée par défaut — jet libre par défaut, la cocher exige une valeur
  const [avecOpposition, setAvecOpposition] = useState(false);
  // v29 LOT 3 (kit) : puces OD DÉSACTIVÉES, style en TIROIR, règle d'effet en
  // feuille, résultat en BOTTOM SHEET, toast discret (kit).
  const [odDesactives, setOdDesactives] = useState<Set<TraitId>>(new Set());
  const [styleTiroirOuvert, setStyleTiroirOuvert] = useState(false);
  const [regleOuverte, setRegleOuverte] = useState<{ titre: string; texte: string; page: string } | null>(null);
  const [feuilleResultat, setFeuilleResultat] = useState(false);
  const [toast, setToast] = useState('');
// Prompt v11 §2 : l'Opposition n'est plus un onglet — bouton qui ouvre la vue dédiée
  const [adversaireOuvert, setAdversaireOuvert] = useState(false);
  const [diffEsprit, setDiffEsprit] = useState(2); // difficulté du test d'espoir (MJ, p.96)
  const [cinematique] = useCinematique(); // prompt v11 §3
  const jetLibre = !avecOpposition; // le moteur garde l'ancienne sémantique interne

  const styleActif = character.conditions.find((c) => c.id === 'style-combat')?.nom.replace('Style : ', '') ?? 'Standard';
  const styleId = STYLES_COMBAT.find((s) => s.nom === styleActif)?.id ?? 'standard';

  // ─── Mode 1 : attaque ───────────────────────────────────────────────
  const armesEquipees = character.armes.filter((a) => a.equipee);
  const [armeId, setArmeId] = useState<string | null>(null);
  const arme: Weapon | undefined = armesEquipees.find((a) => a.id === armeId) ?? armesEquipees[0];
  // v27 §3 (recette S6/S7) : le trait de BASE est fixé par l'arme (Combat en
  // contact, Tir à distance) — il est grisé dans le select de combo :
  // un combo = 2 traits DISTINCTS (p.76-78 & 93-94).
  const traitBase = arme?.type === 'distance' ? 'tir' : 'combat';
  const [sacrificeDes, setSacrificeDes] = useState(0);
  // Combo surchargé via les favoris (« combo:base+combo »)
  const [comboOverride, setComboOverride] = useState<TraitId | null>(null);
  const [jet, setJet] = useState<JetComplet | null>(null);
  const [prep, setPrep] = useState<PreparationAttaque | null>(null);
  const [degatsTouche, setDegatsTouche] = useState<number | null>(null);
  // v27 §3 : les dégâts portés sont désactivés après application (pas de double frappe)
  const [degatsPortes, setDegatsPortes] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);

  // RÈGLES: à compléter — l'opposition est la défense/réaction de L'ADVERSAIRE
  // (valeur donnée par le MJ) ; les valeurs du Paladin ci-dessous ne servent
  // que de repère visuel jusqu'au panneau adversaire.
  const seuil = typeOpposition === 'contact' ? derived.defense : derived.reaction;

  // ─── Seuil effectif : adversaire (points faibles ÷2) ou saisie manuelle ──
  const adversaire = useCharacterStore((s) => s.adversaire);
  const frapperAdversaire = useCharacterStore((s) => s.frapperAdversaire);
  const [violence, setViolence] = useState(0);
  const seuilAdversaire = adversaire ? seuilEffectif(adversaire, prep?.base ?? (arme?.type === 'distance' ? 'tir' : 'combat'), arme?.type === 'distance') : null;
  const seuilUtilise = jetLibre ? null : (seuilAdversaire ?? opposition);
  const modeMj = adversaire?.modeMj === true;

  const lancer = () => {
    if (!arme) return;
    const p = computeAttack(character, arme, styleId, { sacrificeDes, comboTrait: comboOverride ?? undefined, odsDesactives: [...odDesactives] });
    setPrep(p);
    // v29 LOT 3 (kit) : le résultat s'ouvre en BOTTOM SHEET
    setFeuilleResultat(true);
    // Watchtower active : le 1er tir du tour est gratuit, les suivants
    // coûtent 1 PE chacun (FAQ p.455) — notion de tour de la session
    const watchtower = character.metaArmor.capacites.find((c) => c.id === 'watchtower');
    if (watchtower?.active && arme.type === 'distance') {
      if (useCharacterStore.getState().combatSession.tirsCeTour > 0) {
        if (!depenserPEUsage(1)) return; // PE insuffisant : tir refusé (p.130)
      }
      useCharacterStore.setState((s) => ({
        combatSession: { ...s.combatSession, tirsCeTour: s.combatSession.tirsCeTour + 1 },
      }));
    }
    const j = jetComplet(p.nbDes, p.reussitesAuto);
    setJet(j);
    setDegatsTouche(null);
    setDegatsPortes(false);
    journaliserJet({
      arme: arme.nom,
      des: j.des,
      total: j.total,
      seuil: jetLibre ? 0 : (seuilUtilise ?? 0),
      masque: modeMj,
      touche: !jetLibre && touche(j.total, seuilUtilise ?? 0),
      exploit: j.exploit,
      echecCritique: j.echecCritique,
      libre: jetLibre,
    });
  };

  // ─── v27 §3 : les dégâts ne sont PLUS appliqués automatiquement ────────
  // Un jet de touche arme le bouton « Porter les dégâts » (recette S1) :
  // le jet de dégâts/violence ne part qu'au clic (S2) — aucune jauge
  // écrite avant (aucun fetch réseau avant le clic).
  const degatsEnAttente = !jetLibre && jet !== null && prep !== null && arme !== undefined && touche(jet.total, seuilUtilise ?? 0) && !degatsPortes;

  /** S2 : clic « Porter les dégâts » — jet de dégâts de l'arme, application à
   * la cible (frapperAdversaire : CdF → PA, tranches de 5 → PS) + journal. */
  const porterDegats = () => {
    if (!jet || !prep || !arme) return;
    const prof = desDegatsTouche(arme, prep);
    // annexe : la Force s'ajoute aux dégâts de contact (l'OD via computeAttack)
    const fixe = prof.fixe + (arme.type === 'contact' ? character.traits.force : 0);
    const d = jetDegats(prof.nombreDes, fixe);
    setDegatsTouche(d.total);
    setDegatsPortes(true);
    // application à l'adversaire si défini (violence optionnelle pour les bandes)
    frapperAdversaire(d.total, violence > 0 ? { violence } : undefined);
    journaliserJet({
      arme: `${arme.nom} — dégâts portés`,
      des: d.des,
      total: d.total,
      seuil: 0,
      masque: false,
      touche: true,
      exploit: false,
      echecCritique: false,
      degats: d.total,
      libre: false,
    });
  };

  const relancer = () => {
    if (!jet || !prep || !arme) return;
    const j = relanceExploit(jet.des);
    setJet(j);
    setDegatsTouche(null);
    setDegatsPortes(false);
    journaliserJet({
      arme: `${arme.nom} (relance exploit)`,
      des: j.des,
      total: j.total,
      seuil: jetLibre ? 0 : (seuilUtilise ?? 0),
      masque: modeMj,
      touche: !jetLibre && touche(j.total, seuilUtilise ?? 0),
      exploit: j.exploit,
      echecCritique: j.echecCritique,
      libre: jetLibre,
    });
  };

  // ─── Mode 2 : encaissement ──────────────────────────────────────────
  const [degats, setDegats] = useState(0);
  const [ignoreCdF, setIgnoreCdF] = useState(false);
  const [ignoreArmure, setIgnoreArmure] = useState(false);
  const [perceArmure, setPerceArmure] = useState(0);
  const [penetrant, setPenetrant] = useState(0);
  const [resultat, setResultat] = useState<DamageResult | null>(null);

  const encaisser = () => {
    const r = subirDegats({
      degats: Math.max(0, degats),
      ignoreCdF,
      ignoreArmure,
      perceArmure: perceArmure > 0 ? perceArmure : undefined,
      penetrant: penetrant > 0 ? penetrant : undefined,
    });
    setResultat(r);
  };

  // Agonie : tirage de blessure aléatoire 2D6 (p.90-91) — v29 LOT 3 : TOAST discret
  const tirerBlessure = () => {
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    const r = tirerBlessureAgonie(d1, d2);
    setToast(r.mort ? `MORT (${r.nom})` : `Blessure : ${r.nom} — ${r.description}`);
  };

  // v27 §3 (recette S3) : slots occupés par les modules ACTIFS — affichage
  // « Méta-Armure » qui reste en Combat (agrégat d'affichage, pas de règle).
  const slotsPris: Record<SlotZone, number> = { tete: 0, torse: 0, brasGauche: 0, brasDroit: 0, jambeGauche: 0, jambeDroite: 0 };
  for (const mod of character.modules) {
    if (mod.etat !== 'actif') continue;
    for (const [zone, n] of Object.entries(mod.slots)) {
      slotsPris[zone as SlotZone] += n ?? 0;
    }
  }

  return (
    <div className="space-y-5">
      {/* ─── Ruban défensif — 1 ligne (kit LOT 3 : Déf/Réa/Init/CdF + mods du
           style actif) — lecture seule, moteur ──────────────────────────── */}
      <section className="panneau flex items-center justify-around px-2 py-1.5">
        {[
          { label: 'Défense', valeur: derived.defense },
          { label: 'Réaction', valeur: derived.reaction },
          { label: 'Init.', valeur: derived.initiative },
          { label: 'CdF', valeur: derived.cdf },
        ].map((s) => (
          <span key={s.label} className="text-[11px] text-zinc-500">
            {s.label} <b className="chiffres text-sm text-white">{s.valeur}</b>
          </span>
        ))}
        {/* Mods du style actif (kit : le ruban affiche l'effet du style) */}
        {(() => {
          const st = STYLES_COMBAT.find((x) => x.id === styleId);
          if (!st) return null;
          return <span className="rounded border border-neon-cyan/40 px-1.5 py-0.5 text-[10px] text-neon-cyan">{st.bonus}{st.malus ? ` · ${st.malus}` : ''}</span>;
        })()}
      </section>

      {/* ─── Mode 1 : LE <CLASSE> ATTAQUE — module d'attaque hud-brackets
           (kit v29 LOT 3, maquette « Visière Tactique Combat ») ────────── */}
      <section className="hud-brackets space-y-2.5 border border-neon-cyan/30 bg-zinc-900/70 p-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xs uppercase tracking-widest text-neon-cyan">Arsenal de déploiement</h2>
          <p className="text-[10px] text-zinc-600">Touchez un effet = règle</p>
        </div>

        {/* Cartes armes : nom + Moy. X + badges d'effets CLIQUABLES (règle en feuille) */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {armesEquipees.map((a) => (
            <div
              key={a.id}
              className={`panneau shrink-0 p-2 ${arme?.id === a.id ? 'border-neon-cyan/60' : ''}`}
            >
              <button
                type="button"
                onClick={() => { setArmeId(a.id); setJet(null); setDegatsTouche(null); }}
                className={`flex min-h-[44px] items-center gap-2 text-left text-xs ${arme?.id === a.id ? 'text-neon-cyan' : 'text-zinc-300'}`}
              >
                {favorisArmes.includes(a.id) && <span className="text-neon-gold">★</span>}
                <span>
                  <b>{a.nom}</b>
                  {/* Moyenne des dégâts (moteur pur, étiquette `Moy. X`) */}
                  <span className="chiffres ml-1.5 rounded bg-zinc-800 px-1 text-[10px] text-zinc-300">Moy. {moyenneDegats(character, a)}</span>
                </span>
              </button>
              {/* Badges d'effets — chaque badge ouvre la règle (annexe 2) */}
              <div className="mt-1 flex flex-wrap gap-1">
                {a.effets.slice(0, 3).map((eff) => (
                  <button key={eff} type="button" onClick={() => setRegleOuverte(reglePourEffet(eff) ?? REGLE_INCONNUE)}
                    className="rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-400 active:border-neon-cyan/60 active:text-neon-cyan">
                    {eff}
                  </button>
                ))}
                {a.effets.length === 0 && <span className="text-[10px] text-zinc-600">sans effet particulier</span>}
              </div>
            </div>
          ))}
          {armesEquipees.length === 0 && (
            <p className="text-xs text-zinc-500">Aucune arme équipée — onglet Matériel.</p>
          )}
        </div>

        {/* Carte du style — « Changer » ouvre le TIROIR de styles (kit) */}
        <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 px-2.5 py-2">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-zinc-500">Style de combat</p>
            <p className="text-xs text-white">{styleActif} <span className="text-[10px] text-neon-cyan">{(() => { const st = STYLES_COMBAT.find((x) => x.id === styleId); return st ? st.bonus : ''; })()}</span></p>
          </div>
          <button
            type="button"
            onClick={() => setStyleTiroirOuvert(true)}
            className="min-h-[44px] rounded-lg border border-neon-cyan/40 px-3 text-[11px] font-bold text-neon-cyan active:bg-neon-cyan/10"
          >
            Changer
          </button>
        </div>

        {/* Favoris (replié par défaut — prompt v6 §3) */}
        {(favorisArmes.length > 0 || favorisCombos.length > 0) && (
          <details className="mb-2 rounded-lg border border-neon-gold/30 bg-zinc-950 p-2">
            <summary className="min-h-[48px] cursor-pointer py-3 text-xs uppercase tracking-widest text-neon-gold">
              ★ Favoris
            </summary>
            <div className="mt-1 space-y-1.5">
              {favorisArmes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {favorisArmes.map((id) => {
                    const a = character.armes.find((w) => w.id === id);
                    return a ? (
                      <button
                        key={id}
                        type="button"
                        onClick={() => { setArmeId(id); setJet(null); }}
                        className="min-h-[48px] rounded-lg border border-neon-gold/40 px-2.5 text-xs text-neon-gold"
                      >
                        ★ {a.nom}
                      </button>
                    ) : null;
                  })}
                </div>
              )}
              {favorisCombos.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {favorisCombos.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        // v29 fix devops : le favori vaut « combo:base+combo » —
                        // le trait de COMBO est le 2e terme du split (l'ancien
                        // cast direct faisait traits['combat+force'] = undefined → nbDes NaN)
                        const comboTrait = c.split('+')[1];
                        if (comboTrait) setComboOverride(comboTrait as TraitId);
                      }}
                      className="min-h-[48px] rounded-lg border border-zinc-600 px-2.5 text-xs text-zinc-300"
                    >
                      ★ combo {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </details>
        )}

        {/* Jet avec opposition — TOGGLE pilule custom (kit : zéro checkbox native) */}
        <button
          type="button"
          role="switch"
          aria-checked={avecOpposition}
          onClick={() => setAvecOpposition((v) => !v)}
          className={`flex min-h-[44px] w-full items-center gap-2 rounded-full border px-3 text-xs ${avecOpposition ? 'border-neon-cyan bg-neon-cyan/10 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}
        >
          <span className={`h-5 w-9 shrink-0 rounded-full p-0.5 transition-colors ${avecOpposition ? 'bg-neon-cyan/60' : 'bg-zinc-700'}`}>
            <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${avecOpposition ? 'translate-x-4' : ''}`} />
          </span>
          Jet avec opposition — la valeur du MJ sert de seuil
        </button>

        {/* Opposition + type (masqués si adversaire défini — son seuil prime) */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-400">
            {adversaire
              ? <>Cible : <span className="text-neon-gold">{adversaire.nom}</span>{modeMj && ' (MJ)'}</>
              : <>Style : <span className="text-neon-cyan">{styleActif}</span></>}
          </span>
          {!jetLibre && !adversaire && (
            <button
              type="button"
              onClick={() => memoriserOpposition(opposition, typeOpposition === 'contact' ? 'tir' : 'contact')}
              className="min-h-[48px] rounded-lg border border-zinc-700 px-2.5 text-xs text-zinc-300 active:bg-zinc-800"
            >
              {typeOpposition === 'contact' ? 'vs Défense' : 'vs Réaction'}
            </button>
          )}
        </div>
        {!jetLibre && !adversaire && (
        <div className="mb-2 flex items-center gap-2">
          <label htmlFor="opposition" className="w-32 text-xs text-zinc-400">Opposition (MJ)</label>
          {/* v29 LOT 3 (kit) : STEPPER − / valeur / + (plus d'input numérique) */}
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Retirer 1 au seuil" onClick={() => memoriserOpposition(Math.max(0, opposition - 1), typeOpposition)}
              className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">−</button>
            <span id="opposition" className="chiffres w-12 text-center text-xl font-bold text-white">{opposition}</span>
            <button type="button" aria-label="Ajouter 1 au seuil" onClick={() => memoriserOpposition(opposition + 1, typeOpposition)}
              className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">+</button>
          </div>
          {styleId === 'puissant' && (
            <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-400">
              Sacrifier
              <input
                type="number" min={0} max={6} value={sacrificeDes || ''}
                onChange={(e) => setSacrificeDes(parseInt(e.target.value, 10) || 0)}
                className="w-14 rounded border border-zinc-700 bg-zinc-950 px-1 text-center text-white"
              />
              dés
            </label>
          )}
        </div>
        )}

        {/* v29 LOT 3 (maquette) : COMBINAISON DU JET — « Combat + Force · p.76 »
            Base (Arme) affichée en dur + Combo ▾ (le trait de base est grisé :
            un combo = 2 traits DISTINCTS, p.76-78 & 93-94). */}
        {arme && (
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-widest text-zinc-500">
              Combinaison du jet — {traitBase === 'tir' ? 'Tir' : 'Combat'} + {LIBELLES_TRAITS[comboOverride ?? (arme.type === 'contact' ? 'force' : traitBase)]} · p.76
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="panneau p-2">
                <p className="text-[10px] uppercase tracking-widest text-zinc-500">Base (Arme)</p>
                <p className="text-sm text-white">{LIBELLES_TRAITS[traitBase]} <b className="chiffres">{character.traits[traitBase]}D</b></p>
              </div>
              <div className="panneau p-2">
                <p className="text-[10px] uppercase tracking-widest text-zinc-500">Combo ▾</p>
                <select
                  id="combo-atq"
                  value={comboOverride ?? (arme.type === 'contact' ? 'force' : '')}
                  onChange={(e) => setComboOverride(e.target.value as TraitId)}
                  className="min-h-[40px] w-full border-0 bg-transparent text-sm text-white"
                >
                  {groupesTriParAspect().map((g) => (
                    <optgroup key={g.aspect} label={LIBELLES_ASPECTS[g.aspect]}>
                      {g.traits.map((t) => (
                        <option key={t} value={t} disabled={t === traitBase}>
                          {LIBELLES_TRAITS[t]} ({character.traits[t]}){t === traitBase ? ' — base' : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* v29 LOT 3 (kit) : PUCES OD — diode carrée cyan + « +X auto » ;
            un clic désactive l'OD du jet (estomper), OD 0 = puce estompée */}
        {arme && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(() => {
              const traitCombo = (comboOverride ?? (arme.type === 'contact' ? 'force' : null));
              const traitsConcernes = [...new Set<TraitId>([traitBase, ...(traitCombo ? [traitCombo] : [])])];
              const ods = character.overdrives.filter((o) => traitsConcernes.includes(o.trait));
              if (ods.length === 0) return <span className="text-[10px] text-zinc-600">Aucun Overdrive sur ce jet</span>;
              return ods.map((o) => {
                const desactive = odDesactives.has(o.trait);
                return (
                  <button
                    key={o.trait}
                    type="button"
                    onClick={() => setOdDesactives((s) => {
                      const next = new Set(s);
                      if (desactive) next.delete(o.trait); else next.add(o.trait);
                      return next;
                    })}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] ${
                      desactive ? 'border-zinc-800 text-zinc-600' : 'border-neon-cyan/60 bg-neon-cyan/10 text-neon-cyan'
                    }`}
                  >
                    {/* diode carrée du kit (Overdrive) */}
                    <span className={`h-2.5 w-2.5 ${desactive ? 'bg-zinc-700' : 'bg-neon-cyan'}`} />
                    OD {LIBELLES_TRAITS[o.trait]} <b className="chiffres">+{desactive ? 0 : o.niveau} auto</b>
                  </button>
                );
              });
            })()}
          </div>
        )}

        {/* Préparation affichée avant jet */}
        {arme && (
          <p className="text-xs text-zinc-400">
            {computeAttack(character, arme, styleId, { sacrificeDes, comboTrait: comboOverride ?? undefined, odsDesactives: [...odDesactives] }).nbDes} dés +{' '}
            {computeAttack(character, arme, styleId, { sacrificeDes, comboTrait: comboOverride ?? undefined, odsDesactives: [...odDesactives] }).reussitesAuto} auto
            <span className="ml-2 text-zinc-600">
              {arme.type === 'contact' ? 'Combat + Force' : 'Tir'}{comboOverride ? ` + combo ${comboOverride}` : ''} · p.76-78
              {!jetLibre && adversaire?.vitesse !== undefined
                ? ` · véhicule en mouvement : difficulté ${3 * adversaire.vitesse} (p.104)`
                : !jetLibre && ` · repère vs ${seuil}`}
            </span>
          </p>
        )}

        {/* POOL TOTAL + CTA chanfreiné (kit : « Lancer l'attaque (7D + 1) ») */}
        {arme && (() => {
          const prepPool = computeAttack(character, arme, styleId, { sacrificeDes, comboTrait: comboOverride ?? undefined, odsDesactives: [...odDesactives] });
          return (
            <>
              <p className="text-center text-[11px] uppercase tracking-widest text-zinc-500">
                Pool total : <b className="chiffres text-sm text-white">{prepPool.nbDes}D6</b> + <b className="chiffres text-sm text-neon-cyan">{prepPool.reussitesAuto} auto</b>
              </p>
              <button
                type="button"
                onClick={lancer}
                disabled={!arme || (!jetLibre && !adversaire && opposition <= 0)}
                className="bouton-primaire chanfrein min-h-[56px] w-full text-base font-bold uppercase tracking-widest disabled:opacity-40 active:brightness-90"
              >
                Lancer l'attaque ({prepPool.nbDes}D + {prepPool.reussitesAuto})
              </button>
            </>
          );
        })()}


        {/* v29 LOT 3 (kit) : RÉSULTAT EN BOTTOM SHEET — D6 pairs surlignés,
            dégâts lancé/moyenne ; fermeture par X ou fond */}
        {jet && prep && feuilleResultat && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
            role="dialog" aria-modal
            onClick={() => setFeuilleResultat(false)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="w-full max-w-md space-y-2 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Résultat de l'attaque</p>
              <button type="button" aria-label="Fermer" onClick={() => setFeuilleResultat(false)} className="h-10 w-10 text-zinc-400 active:text-white"><X className="h-5 w-5" /></button>
            </div>
            <ResultatAnime
              total={modeMj ? '???' : jet.total}
              verdict={jetLibre ? 'succes' : touche(jet.total, seuilUtilise ?? 0) ? 'succes' : 'echec'}
              cinematique={cinematique}
            >
              <p className="text-xs text-zinc-500">{jet.des.length} dés · {jet.reussitesAuto} auto</p>
              <p className="my-1 text-4xl font-bold text-white">
                {modeMj ? '???' : jet.total}
                {!jetLibre && !modeMj && <span className="text-xl text-zinc-500"> vs {seuilUtilise}</span>}
              </p>
              {jetLibre ? (
                <p className="text-sm text-zinc-400">
                  {jet.reussites} réussites (dés pairs) — à comparer à la valeur du MJ
                </p>
              ) : modeMj ? (
                // Mode MJ : seul TOUCHE/RATE est affiché (le MJ ne révèle pas
                // défense/réaction — règle p.86)
                touche(jet.total, seuilUtilise ?? 0) ? (
                  <p className="text-2xl font-bold uppercase tracking-widest text-neon-cyan">Touche !</p>
                ) : (
                  <p className="text-2xl font-bold uppercase tracking-widest text-zinc-500">Rate</p>
                )
              ) : touche(jet.total, seuilUtilise ?? 0) ? (
                <p className="text-2xl font-bold uppercase tracking-widest text-neon-cyan">Touche !</p>
              ) : (
                <p className="text-2xl font-bold uppercase tracking-widest text-zinc-500">Rate</p>
              )}
              {jet.exploit && (
                <p className="mt-1 text-xs font-semibold uppercase text-neon-gold">Exploit — tous les dés sont pairs (p.77)</p>
              )}
              {jet.echecCritique && (
                <p className="mt-1 text-xs font-semibold uppercase text-red-400">Échec critique — tous impairs (p.77)</p>
              )}
            </ResultatAnime>

            {jet.exploit && (
              <button
                type="button"
                onClick={relancer}
                className="min-h-[48px] w-full rounded-lg bg-neon-gold/15 text-sm font-semibold text-neon-gold active:bg-neon-gold/25"
              >
                Relancer (exploit — p.77)
              </button>
            )}

            {/* v27 §3 (recette S1/S2) : les dégâts ne partent PAS automatiquement —
                le bouton « Porter les dégâts » déclenche le jet de dégâts/violence
                et l'application à la cible (CdF → PA, tranches de 5 → PS).
                Aucune jauge ni écriture réseau avant le clic. */}
            {degatsEnAttente && (
              <div className="space-y-2 rounded-lg border border-red-900/40 bg-zinc-950 p-2.5">
                <div className="flex items-center gap-2">
                  <label htmlFor="violence-portee" className="text-xs text-zinc-400">Violence (bandes)</label>
                  <input
                    id="violence-portee"
                    type="number"
                    min={0}
                    value={violence || ''}
                    onChange={(e) => setViolence(parseInt(e.target.value, 10) || 0)}
                    className="min-h-[44px] w-16 rounded border border-zinc-700 bg-zinc-950 px-1 text-center text-white"
                  />
                <span className="text-[11px] text-zinc-600">violence {formaterProfil(arme!.violence)} (p.89) · Moy. {moyenneDegats(character, arme!)} — jet ou moyenne basse (p.89)</span>
                </div>
                <button
                  type="button"
                  onClick={porterDegats}
                  className="min-h-[48px] w-full rounded-lg bg-red-900/40 text-sm font-bold uppercase tracking-wider text-red-300 active:bg-red-900/60"
                >
                  Porter les dégâts
                </button>
              </div>
            )}
            {degatsTouche !== null && (
              <div className="rounded-lg border border-neon-cyan/40 bg-zinc-950 p-2.5 text-center">
                <p className="text-xs text-zinc-500">Dégâts portés (à reporter au MJ)</p>
                <p className="text-3xl font-bold text-neon-cyan">{degatsTouche}</p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {arme?.degats.nombre}D6+bonus{prep.desDegatsPile > 0 ? ` +${prep.desDegatsPile} (pilonnage)` : ''}
                  {prep.desSacrifies > 0 ? ` +${prep.desSacrifies} (puissant)` : ''}
                  {arme!.type === 'contact' ? ` +Force ${character.traits.force}` : ''} · violence {formaterProfil(arme!.violence)} (p.89)
                </p>
              </div>
            )}

            {/* Détail du jet — repliable par défaut (prompt v5) */}
            <button
              type="button"
              onClick={() => setDetailVisible((v) => !v)}
              aria-expanded={detailVisible}
              className="min-h-[48px] w-full rounded-lg border border-zinc-800 text-xs text-zinc-400 active:bg-zinc-800"
            >
              {detailVisible ? '▾ Masquer le détail du jet' : '▸ Détail du jet'}
            </button>
            {detailVisible && (
              <div className="space-y-1 rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-xs">
                {/* v29 LOT 3 (kit) : D6 PAIRS SURLIGNÉS (réussite = dé pair) */}
                <div className="flex flex-wrap gap-1.5">
                  {jet.des.map((d, i) => (
                    <span key={i} className={`chiffres flex h-9 w-9 items-center justify-center border text-sm font-bold ${d % 2 === 0 ? 'border-neon-cyan bg-neon-cyan/15 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}>
                      {d}
                    </span>
                  ))}
                </div>
                {prep.detail.map((ligne, i) => (
                  <p key={i} className="text-zinc-500">· {ligne}</p>
                ))}
              </div>
            )}
            </motion.div>
          </motion.div>
        )}
      </section>

      {/* ─── v29 LOT 3 (kit) : la section « Style de combat » autonome est
           RETIRÉE — le style vit dans la carte du module d'attaque avec
           un tiroir « Changer » (favoris en tête). ───────────────────── */}

      {/* ─── Héroïsme rapide (p.96-97) — v28 E4 : le bloc « tours » est
           supprimé (le suivi de tour reste interne au store, Reset combat
           recharge le 1er tir gratuit de Watchtower) ───────────────────── */}
      <section className="flex gap-2">
        <button
          type="button"
          onClick={() => utiliserHeroisme('carte-destin')}
          disabled={character.jauges.heroisme.current < 3}
          className="min-h-[48px] flex-1 rounded-lg border border-neon-gold/40 text-xs text-neon-gold disabled:opacity-40 active:bg-neon-gold/10"
        >
          ★ Carte du destin (3 pts)
        </button>
      </section>

      <Accordion titre="Héroïsme — usages" compteur={character.jauges.heroisme.current} sousTitre="1 point chacun (p.96-97)" accent="gold">
        <div className="space-y-1.5">
          {/* Test d'espoir (p.96) — jet Sang-Froid combo Hargne côté MJ */}
          <div className="rounded-lg border border-zinc-700 bg-zinc-950 p-2">
            <p className="mb-1 text-xs text-zinc-400">Test d'espoir (p.96) — jet Sang-Froid combo Hargne, difficulté MJ</p>
            {/* Prompt v14 §4 : vrai jet automatique (base Sang-Froid combo Hargne) */}
            <div className="mb-1.5 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={12}
                value={diffEsprit}
                onChange={(e) => setDiffEsprit(Number(e.target.value) || 0)}
                className="min-h-[44px] w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-white"
                title="Difficulté fixée par le degré de désespoir (MJ, p.96)"
              />
              <button
                type="button"
                onClick={() => {
                  // jet réel : dés de sangfroid + hargne (mécanique p.76-78)
                  const n = (character.traits.sangfroid ?? 0) + (character.traits.hargne ?? 0);
                  const des = Array.from({ length: n }, () => 1 + Math.floor(Math.random() * 6));
                  const reussites = des.filter((d) => d % 2 === 0).length;
                  const succes = reussites > diffEsprit;
                  const r = testerEspoir(succes, 1 + Math.floor(Math.random() * 6));
                  setToast(`${succes ? '✓ Réussite' : '✗ Échec'} (${reussites} réussites sur ${des.length} dés vs ${diffEsprit}) — ${r.perte} Espoir perdus (p.96).`);
                }}
                className="min-h-[48px] flex-1 rounded-lg bg-neon-gold/15 text-xs font-bold text-neon-gold active:bg-neon-gold/25"
              >
                🎲 Lancer le test d'espoir
              </button>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => { const r = testerEspoir(true, 1 + Math.floor(Math.random() * 6)); setToast(`Réussite : aucune perte (${r.perte} Espoir perdus).`); }}
                className="min-h-[48px] flex-1 rounded-lg bg-neon-cyan/15 text-xs text-neon-cyan active:bg-neon-cyan/25"
              >
                Réussite
              </button>
              <button
                type="button"
                onClick={() => { const r = testerEspoir(false, 1 + Math.floor(Math.random() * 6)); setToast(`Échec : −${r.perte} Espoir (1D6, p.96).`); }}
                className="min-h-[48px] flex-1 rounded-lg bg-red-900/40 text-xs text-red-300 active:bg-red-900/60"
              >
                Échec (−1D6)
              </button>
            </div>
          </div>
          {(
            [
              { usage: 'ignorer-agonie', nom: 'Ignorer une mise à l\u2019agonie', desc: 'Conserve 1 PS exactement' },
              { usage: 'garder-espoir', nom: 'Garder le dernier espoir', desc: 'Conserve 1 Espoir exactement' },
              { usage: 'relancer-jet', nom: 'Relancer un jet raté', desc: 'Sur l\u2019instant' },
              { usage: 'degats-maximum', nom: 'Dégâts maximum', desc: 'Arme au max' },
              { usage: 'combo-supplementaire', nom: 'Combo supplémentaire', desc: 'À déclarer avant le jet' },
            ] as const
          ).map((u) => (
            <button
              key={u.usage}
              type="button"
              disabled={character.jauges.heroisme.current < 1}
              onClick={() => { const r = utiliserHeroisme(u.usage); setToast(r.ok ? (r.effet ?? '') : (r.raison ?? '')); }}
              className="flex min-h-[48px] w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-left text-xs disabled:opacity-40"
            >
              <span className="text-zinc-200">{u.nom}</span>
              <span className="text-[11px] text-zinc-500">{u.desc}</span>
            </button>
          ))}
        </div>
      </Accordion>

      {/* ─── Mode 2 : LE {CLASSE} ENCAISSE — v29 LOT 1 §3 : replié par défaut
           (les joueurs n'ouvrent qu'encaisser ; la recette S8 reste jouable
           en déroulant). ─────────────────────────────────────────────────── */}
      <Accordion titre={`Le ${libelleClasse} encaisse`} accent="gold" sousTitre="dégâts → CdF → PA tranches 5 → PS">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <label htmlFor="degats" className="w-24 text-xs text-zinc-400">Dégâts</label>
            <input
              id="degats"
              type="number"
              min={0}
              value={degats || ''}
              onChange={(e) => setDegats(parseInt(e.target.value, 10) || 0)}
              className="min-h-[48px] w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-center text-white"
            />
          </div>
          {/* v29 LOT 3 (kit) : toggles pilule custom — zéro checkbox native OS */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button" role="switch" aria-checked={ignoreCdF}
              onClick={() => setIgnoreCdF((v) => !v)}
              className={`flex min-h-[48px] items-center gap-2 rounded-full border px-2.5 ${ignoreCdF ? 'border-neon-cyan bg-neon-cyan/10 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}
            >
              <span className={`h-4 w-7 shrink-0 rounded-full p-0.5 ${ignoreCdF ? 'bg-neon-cyan/60' : 'bg-zinc-700'}`}>
                <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${ignoreCdF ? 'translate-x-3' : ''}`} />
              </span>
              Ignore CdF
            </button>
            <button
              type="button" role="switch" aria-checked={ignoreArmure}
              onClick={() => setIgnoreArmure((v) => !v)}
              className={`flex min-h-[48px] items-center gap-2 rounded-full border px-2.5 ${ignoreArmure ? 'border-neon-cyan bg-neon-cyan/10 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}
            >
              <span className={`h-4 w-7 shrink-0 rounded-full p-0.5 ${ignoreArmure ? 'bg-neon-cyan/60' : 'bg-zinc-700'}`}>
                <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${ignoreArmure ? 'translate-x-3' : ''}`} />
              </span>
              Ignore armure
            </button>
            <label className="flex min-h-[48px] items-center gap-2 rounded-lg bg-zinc-950 px-2">
              Perce armure
              <input type="number" min={0} value={perceArmure || ''} onChange={(e) => setPerceArmure(parseInt(e.target.value, 10) || 0)} className="w-16 rounded border border-zinc-700 bg-zinc-950 px-1 text-center text-white" />
            </label>
            <label className="flex min-h-[48px] items-center gap-2 rounded-lg bg-zinc-950 px-2">
              Pénétrant
              <input type="number" min={0} value={penetrant || ''} onChange={(e) => setPenetrant(parseInt(e.target.value, 10) || 0)} className="w-16 rounded border border-zinc-700 bg-zinc-950 px-1 text-center text-white" />
            </label>
          </div>
          <button
            type="button"
            onClick={encaisser}
            className="min-h-[48px] w-full rounded-lg bg-red-900/40 text-sm font-semibold uppercase tracking-wider text-red-300 active:bg-red-900/60"
          >
            Encaisser
          </button>

          {resultat && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-1 rounded-lg border border-zinc-700 bg-zinc-950 p-2 text-xs">
              {resultat.degatsApresCdF === 0 ? (
                <p className="text-neon-cyan">Champ de force : aucun dégât (règle p.130)</p>
              ) : (
                <ul className="space-y-0.5 text-zinc-300">
                  <li>PA encaissés : <span className="text-white">{resultat.degatsSurPA}</span> → PA restants {resultat.nouvellesJauges.pa}</li>
                  {resultat.psPerdusTranche > 0 && (
                    <li className="text-amber-300">Secousse dans l'armure : −{resultat.psPerdusTranche} PS (tranche de 5, p.130)</li>
                  )}
                  {resultat.degatsSurPS > 0 && (
                    <li className="text-red-300">PS touchés : −{resultat.degatsSurPS} → PS restants {resultat.nouvellesJauges.ps}</li>
                  )}
                  {resultat.armureFoldedAuto && (
                    <li className="font-semibold text-red-300">Armure foldée automatiquement (0 PA → Guardian, p.130)</li>
                  )}
                </ul>
              )}
            </motion.div>
          )}

          {/* À 0 PS : agonie — accès au tirage de blessure (p.90-91) */}
          {derived.etatAgonie && (
            <button
              type="button"
              onClick={tirerBlessure}
              className="min-h-[48px] w-full rounded-lg bg-red-900/60 text-sm font-bold uppercase tracking-wider text-white active:bg-red-900"
            >
              Tirer une blessure aléatoire (2D6 — p.91)
            </button>
          )}
        </div>
      </Accordion>

      {/* ─── Historique des jets de la phase (replié) ───────────────── */}
      <Accordion titre="Historique des jets" compteur={historique.length} accent="cyan">
        {historique.length === 0 ? (
          <p className="text-xs text-zinc-600">Aucun jet cette phase.</p>
        ) : (
          <ul className="space-y-1">
            {historique.map((j) => (
              <li key={j.id} className={`rounded-lg border px-2.5 py-1.5 text-xs ${j.touche ? 'border-neon-cyan/40' : 'border-zinc-800'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-white">{j.arme}</span>
                  <span className={j.touche ? 'text-neon-cyan font-bold' : 'text-zinc-500'}>
                    {j.masque ? '??? vs ???' : `${j.total} vs ${j.seuil}`} — {j.touche ? 'TOUCHE' : 'rate'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  [{j.des.join(', ')}]{j.degats !== undefined ? ` · dégâts ${j.degats}` : ''}
                  {j.exploit ? ' · EXPLOIT' : ''}{j.echecCritique ? ' · échec critique' : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Accordion>

      {/* ─── Armure : fold rapide (replié) ──────────────────────────── */}
      <Accordion titre="Armure" sousTitre={character.armureDeployee ? `déployée · ${character.metaArmor.paTotal} PA` : 'Guardian · 5 PA · CdF 5'} accent="gold">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => { setMessageArmure(basculerArmure(true) ? '' : 'Fiche scellée — déverrouille l\'édition dans la Feuille'); }}
            disabled={character.armureDeployee}
            className="min-h-[48px] rounded-lg border border-neon-cyan/40 text-xs text-neon-cyan disabled:opacity-40 active:bg-neon-cyan/10"
          >
            Déployer
          </button>
          <button
            type="button"
            onClick={() => { setMessageArmure(basculerArmure(false) ? '' : 'Fiche scellée — déverrouille l\'édition dans la Feuille'); }}
            disabled={!character.armureDeployee}
            className="min-h-[48px] rounded-lg border border-zinc-700 text-xs text-zinc-400 disabled:opacity-40 active:bg-zinc-800"
          >
            Replier → Guardian
          </button>
        </div>
        {/* S5 (QA) : refus explicite — fiche scellée, état local INTACT */}
        {messageArmure && (
          <p role="alert" className="mt-2 rounded-lg border border-red-900 bg-red-900/40 px-2.5 py-2 text-xs text-red-300">
            {messageArmure}
          </p>
        )}
        {/* ─── v27 §3 (recette S3) : capacités d'armure — la SEULE section
             Méta-Armure qui reste en Combat (le catalogue d'achat reste en ⚒). */}
        <div className="mt-3 space-y-2">
          <h3 className="font-display text-xs uppercase tracking-widest text-neon-gold">Capacités d'armure</h3>
          {character.metaArmor.capacites.map((cap) => (
            <div key={cap.id} className={`rounded-lg border p-2 ${cap.active ? 'border-neon-cyan/50' : 'border-zinc-800'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white">{cap.nom}</span>
                <button
                  type="button"
                  onClick={() => activerCapacite(cap.id, !cap.active)}
                  className={`min-h-[44px] rounded-lg px-2.5 text-[11px] ${cap.active ? 'bg-neon-cyan/15 text-neon-cyan' : 'border border-zinc-700 text-zinc-400'}`}
                >
                  {cap.active ? 'Désactiver' : 'Activer'}
                </button>
              </div>
              <p className="text-[10px] text-zinc-500">{cap.coutPE} PE · {cap.duree}</p>
              {/* Shrine : maintenance 1 PE / tour (FAQ p.455) */}
              {cap.id === 'shrine' && cap.active && (
                <button
                  type="button"
                  onClick={() => setMessageCapacite(payerMaintenanceShrine() ? 'Shrine maintenu (−1 PE)' : 'Pas assez de PE — maintenance impossible')}
                  className="mt-1 min-h-[44px] w-full rounded-lg bg-neon-gold/15 text-[11px] text-neon-gold"
                >
                  Payer maintenance (1 PE / tour)
                </button>
              )}
              {/* Goliath (Barbarian) : mètres gagnés, 2 PE/mètre (p.168) */}
              {cap.id === 'goliath' && (
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={goliathMetres || ''}
                    onChange={(e) => setGoliathMetres(parseInt(e.target.value, 10) || 0)}
                    placeholder="m"
                    className="min-h-[44px] w-14 rounded border border-zinc-700 bg-zinc-950 px-1 text-center text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setMessageCapacite(activerGoliath(goliathMetres).message)}
                    className="min-h-[44px] flex-1 rounded-lg border border-neon-cyan/40 text-[11px] text-neon-cyan"
                  >
                    Goliath ({character.goliathMetres} m actif)
                  </button>
                </div>
              )}
            </div>
          ))}
          {messageCapacite && <p className="rounded-lg bg-zinc-950 p-2 text-[11px] text-zinc-300">{messageCapacite}</p>}
        </div>

        {/* v27 §3 (recette S3) : modes de classe — déplacés de la Feuille (S17).
            Les capacités d'armure ne vivent PLUS sur la Feuille : elles sont ICI. */}
        <div className="mt-3">
          <CapacitesClasse />
        </div>

        {/* v27 §3 (recette S3) : la partie « Méta-Armure » (slots + modules
            installés) reste visible — le catalogue d'achat reste en ⚒ Équipement. */}
        <div className="mt-3 space-y-1.5">
          <h3 className="font-display text-xs uppercase tracking-widest text-neon-gold">Modules installés</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {ZONES.map((z) => (
              <div key={z.id} className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-1.5 text-center">
                <p className="text-[10px] uppercase text-zinc-500">{z.nom}</p>
                <p className="text-xs text-white">{slotsPris[z.id]}/{character.metaArmor.slots[z.id]}</p>
              </div>
            ))}
          </div>
          {character.modules.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
              <div>
                <p className="text-xs text-white">{m.nom} {m.etat === 'actif' && <span className="text-neon-cyan">● actif</span>}</p>
                <p className="text-[10px] text-zinc-500">{m.coutPE ? `${m.coutPE} PE` : 'sans énergie'} · {m.duree}</p>
              </div>
              <button
                type="button"
                onClick={() => activerModule(m.id, m.etat !== 'actif')}
                className="min-h-[44px] rounded-lg bg-neon-cyan/15 px-2.5 text-[11px] text-neon-cyan active:bg-neon-cyan/25"
              >
                {m.etat === 'actif' ? 'Désactiver' : 'Activer'}
              </button>
            </div>
          ))}
        </div>
      </Accordion>

            {/* ─── Opposition (prompt v11 §2 : bouton, pas un onglet) ──────── */}
      <button
        type="button"
        onClick={() => setAdversaireOuvert((o) => !o)}
        className="min-h-[48px] w-full rounded-lg border border-zinc-700 text-sm text-zinc-300 active:bg-zinc-800"
      >
        {adversaireOuvert ? 'Masquer' : 'Préparer'} l'adversaire
      </button>
      {adversaireOuvert && (
        <>
          <PanneauAdversaire />
          <PanneauEnvironnement />
        </>
      )}

      {/* ─── MODE ASSAUT (règles maison) — gestion de masse de la horde ── */}
      <button
        type="button"
        onClick={() => router.push('/personnage/assaut')}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-amber-700/50 text-xs font-semibold uppercase tracking-widest text-amber-400 active:bg-amber-900/20"
      >
        <Skull className="h-4 w-4" aria-hidden /> Mode Assaut (gestion de masse)
      </button>

      {/* ─── Reset combat ───────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => resetCombat()}
        className="mb-2 min-h-[48px] w-full rounded-lg border border-neon-gold/40 text-xs font-semibold uppercase tracking-wider text-neon-gold active:bg-neon-gold/10"
      >
        Reset combat (retour Camelot)
      </button>

      {/* ─── v29 LOT 3 (kit) : TIROIRS & FEUILLES du module ─────────────── */}
      {/* Tiroir du style de combat — favoris en tête, réglage en Bottom Sheet */}
      {styleTiroirOuvert && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="dialog" aria-modal onClick={() => setStyleTiroirOuvert(false)}>
          <div className="w-full max-w-md space-y-2 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Style de combat (p.87-89)</p>
              <button type="button" aria-label="Fermer" onClick={() => setStyleTiroirOuvert(false)} className="h-10 w-10 text-zinc-400 active:text-white"><X className="h-5 w-5" /></button>
            </div>
            {[...STYLES_COMBAT].sort((a, b) =>
              Number(favoris.includes(`style:${b.id}`)) - Number(favoris.includes(`style:${a.id}`)),
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { declarerStyle(s.id); setStyleTiroirOuvert(false); setToast(`Style déclaré : ${s.nom}`); }}
                className={`min-h-[48px] w-full rounded-lg border px-2.5 text-left text-xs ${styleActif === s.nom ? 'border-neon-cyan text-neon-cyan' : 'border-zinc-800 text-zinc-300'}`}
              >
                <b>{favoris.includes(`style:${s.id}`) ? '★ ' : ''}{s.nom}</b>
                <span className="block text-[11px] text-zinc-500">{s.bonus}{s.malus ? ` · ${s.malus}` : ''}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => { basculerFavori(`style:${styleId}`); setToast(favoris.includes(`style:${styleId}`) ? 'Favori retiré' : 'Favori ajouté'); }}
              className="min-h-[48px] w-full rounded-lg border border-neon-gold/40 text-xs text-neon-gold"
            >
              {favoris.includes(`style:${styleId}`) ? '★ Retirer le favori du style actif' : '☆ Ajouter le style actif aux favoris'}
            </button>
          </div>
        </div>
      )}

      {/* Feuille de RÈGLE d'effet (« Touchez un effet = règle » — annexe 2) */}
      {regleOuverte && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="dialog" aria-modal onClick={() => setRegleOuverte(null)}>
          <div className="w-full max-w-md space-y-2 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="font-display text-sm text-neon-cyan">{regleOuverte.titre}</p>
              <button type="button" aria-label="Fermer" onClick={() => setRegleOuverte(null)} className="h-10 w-10 text-zinc-400 active:text-white"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm leading-relaxed text-zinc-300">{regleOuverte.texte}</p>
            <p className="text-[11px] text-zinc-600">{regleOuverte.page}</p>
          </div>
        </div>
      )}

      {/* TOAST discret auto-dismiss (fix devops — jamais alert()) */}
      <Toast message={toast} onClear={() => setToast('')} />
    </div>
  );
}
