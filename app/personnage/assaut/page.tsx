'use client';

/**
 * PAGE « MODE ASSAUT » (règles maison NunnuN — gestion de masse, brief §4).
 * Équivalent numérique du tableau Velleda : timeline de MINUTES (1 tour =
 * 1 minute, horloge d'incidents), carte des ZONES + coches d'ennemis
 * (aucun PS/PA/CdF hostile), module de FRAPPE au moteur réel, taxe de
 * horde en CHOIX DU JOUEUR, zoom boss (danger passif −5 PA).
 * Zéro modif de modèle de données : l'état de la table vit en page, les
 * coûts/PE/jauges touchent le personnage via les actions du store.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Swords, Timer, X, Skull, BookOpen } from 'lucide-react';
import Toast from '../../../components/ui/Toast';
import { useCharacterStore } from '@/store/characterStore';
import { computeAttack, type PreparationAttaque } from '../../../src/engine/attaque';
import { jetComplet, compterReussites, type JetComplet } from '../../../src/engine/dice';
import { applyDamage, moyenneDegats, type DamageResult } from '../../../src/engine/damage';
import {
  MINUTES_ASSAUT, SEUIL_DEUX_COCHES, EXCEDENT_LOURD, PE_ESQUIVE, TAXE_BOSS_PA,
  DIFFICULTE_MASSE, COCHES_PAR_TYPE, touchesVersCoches, detecterEffetsAssaut,
  degatsHorde, type TypeEnnemi,
} from '../../../src/engine/assaut';
import { ZONES_ASSAUT, INCIDENTS_ASSAUT, libellePorte } from '../../../src/data/assaut';
import { STYLES_COMBAT } from '../../../src/engine/combat';

/** Ennemis de la table — coches, zéro fiche hostile (kit). */
interface EnnemiTable { id: string; nom: string; type: TypeEnnemi; coches: number }

const SEED_ENNEMIS: Record<string, EnnemiTable[]> = {
  barbican: [{ id: 'b1', nom: 'Sbires du pont-levis', type: 'sbire', coches: 0 }],
  cour: [
    { id: 'c1', nom: 'Hommes d\u2019armes', type: 'moyen', coches: 0 },
    { id: 'c2', nom: 'Arbalétriers', type: 'sbire', coches: 0 },
  ],
  chapelle: [{ id: 'p1', nom: 'Garde de reliquaire', type: 'lourd', coches: 0 }],
  ecuries: [{ id: 'e1', nom: 'Palefreniers armés', type: 'sbire', coches: 0 }],
  donjon: [{ id: 'd1', nom: 'LE CHEF', type: 'lourd', coches: 0 }],
};

export default function AssautPage() {
  const character = useCharacterStore((s) => s.character);
  const derived = useCharacterStore((s) => s.derived);
  const depenserPEUsage = useCharacterStore((s) => s.depenserPEUsage);
  // v29 fix devops : la taxe de horde passe par l'ACTION CANONIQUE subirDegats —
  // l'ancien applyDamage + setState brut ne recalculait PAS `derived` (PA/PS/agonie
  // restés faux à l'écran) et ne repliait pas l'armure à 0 PA (p.130).
  const subirDegats = useCharacterStore((s) => s.subirDegats);
  const router = useRouter();

  // ── ÉTAT DE LA TABLE (page locale — aucun modèle de données touché) ──
  const [minute, setMinute] = useState(1); // 1..MINUTES_ASSAUT
  const [zones, setZones] = useState(() => Object.fromEntries(Object.entries(SEED_ENNEMIS).map(([z, es]) => [z, es.map((e) => ({ ...e }))])));
  const [zoneCible, setZoneCible] = useState('cour');
  const [cibleId, setCibleId] = useState<string | null>(null);
  const [zoomBoss, setZoomBoss] = useState(false);
  const [tiroirTaxe, setTiroirTaxe] = useState(false);
  const [toast, setToast] = useState('');

  // ── MODULE DE FRAPPE (moteur réel) ───────────────────────────────────
  const armesEquipees = character.armes.filter((a) => a.equipee);
  const [armeId, setArmeId] = useState<string | null>(null);
  const arme = armesEquipees.find((a) => a.id === armeId) ?? armesEquipees[0];
  const styleId = 'standard';
  const [prep, setPrep] = useState<PreparationAttaque | null>(null);
  const [jet, setJet] = useState<JetComplet | null>(null);
  const [feuilleResultat, setFeuilleResultat] = useState(false);
  const [resultatTaxe, setResultatTaxe] = useState<DamageResult | null>(null);

  const ennemisZone = zones[zoneCible] ?? [];
  const cible = ennemisZone.find((e) => e.id === cibleId) ?? null;
  const cochesRestantes = cible ? COCHES_PAR_TYPE[cible.type] - cible.coches : 0;
  const zonesNettoyees = Object.values(zones).filter((es) => es.every((e) => e.coches >= COCHES_PAR_TYPE[e.type])).length;
  const ciblesRestantes = Object.values(zones).flat().filter((e) => e.coches < COCHES_PAR_TYPE[e.type]).length;

  const frapper = () => {
    if (!arme) return;
    const p = computeAttack(character, arme, styleId, {});
    setPrep(p);
    setJet(jetComplet(p.nbDes, p.reussitesAuto));
    setFeuilleResultat(true);
  };

  /** Calcul des coches du jet en cours (moteur pur touchesVersCoches). */
  const resultatFrappe = (() => {
    if (!jet || !prep || !arme || !cible) return null;
    const reussites = compterReussites(jet.des) + jet.reussitesAuto;
    const touche = reussites > DIFFICULTE_MASSE;
    const opts = { cibleLourde: cible.type === 'lourd' };
    const coches = touche
      ? touchesVersCoches(moyenneDegats(character, arme), Math.max(0, reussites - DIFFICULTE_MASSE), arme, character, opts)
      : { coches: 0, raison: ['raté — aucune coche'] };
    return { reussites, touche, ...coches };
  })();

  /** Marquer les coches — dispersion/ultraviolence : sbire voisin auto (kit). */
  const marquerCoches = () => {
    const rf = resultatFrappe;
    if (!rf?.touche || !cible) return;
    const opts = detecterEffetsAssaut(arme!);
    setZones((prev) => {
      const z = { ...prev };
      z[zoneCible] = (z[zoneCible] ?? []).map((e) => e.id === cible.id ? { ...e, coches: Math.min(COCHES_PAR_TYPE[e.type], e.coches + rf.coches) } : e);
      // effet de zone : 1 coche auto sur le premier sbire encore debout de la zone
      if (opts.dispersionOuUltraviolence) {
        z[zoneCible] = (z[zoneCible] ?? []).map((e) => e.type === 'sbire' && e.coches < 1 && e.id !== cible.id ? { ...e, coches: 1 } : e);
      }
      return z;
    });
    const notes = [
      ...(opts.dispersionOuUltraviolence ? ['dispersion/ultraviolence : sbire voisin marqué'] : []),
      ...(opts.chocOuParasitage ? ['choc/parasitage : pas de riposte de cette cible'] : []),
    ];
    setToast(notes.length > 0 ? `${rf.coches} coche(s) marquées — ${notes.join(' · ')}` : `${rf.coches} coche(s) marquées`);
    setFeuilleResultat(false);
  };

  /** FIN DE MINUTE — taxe de horde : CHOIX DU JOUEUR (décision MJ). */
  const payerTaxe = () => {
    const taxe = degatsHorde(ciblesRestantes);
    // ACTION CANONIQUE du store : derived recalculé + fold automatique à 0 PA
    const r = subirDegats({ degats: taxe });
    setResultatTaxe(r);
    setToast(`Taxe de horde : −${taxe} subis (choix « encaisser »)`);
    setTiroirTaxe(false);
    minuteSuivante();
  };

  const esquiverTaxe = () => {
    if (!depenserPEUsage(PE_ESQUIVE)) {
      setToast(`Pas assez de PE — l'esquive coûte ${PE_ESQUIVE} PE (p.130)`);
      return;
    }
    setToast(`Esquive : −${PE_ESQUIVE} PE, aucune contrepartie`);
    setResultatTaxe(null);
    setTiroirTaxe(false);
    minuteSuivante();
  };

  const minuteSuivante = () => {
    // ZOOM BOSS : la horde devient danger environnemental passif (−5 PA par
    // minute pour chaque zone non nettoyée, kit).
    if (zoomBoss && ciblesRestantes > 0) {
      // même canal : subirDegats (derived recalculé, armure repliée à 0 PA)
      subirDegats({ degats: TAXE_BOSS_PA });
      setToast((t) => `${t} · zoom boss : danger passif −${TAXE_BOSS_PA} (${ciblesRestantes} cibles restantes)`);
    }
    setMinute((m) => Math.min(MINUTES_ASSAUT, m + 1));
  };

  // incident de la minute (horloge — 1 minute = 1 incident majeur)
  const incident = INCIDENTS_ASSAUT[(minute - 1) % INCIDENTS_ASSAUT.length]!;

  return (
    <main className="micro-grille mx-auto max-w-md lg:max-w-2xl space-y-4 px-3 pb-24 pt-4">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-xl text-neon-cyan">Mode Assaut</h1>
        {/* Zoom avant boss (kit) : retour aux RÈGLES COMPLÈTES */}
        <button
          type="button"
          onClick={() => router.push('/personnage/combat')}
          className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-neon-gold/40 px-2.5 text-[11px] text-neon-gold active:bg-neon-gold/10"
        >
          <BookOpen className="h-4 w-4" aria-hidden /> Règles complètes
        </button>
      </header>

      {/* ─── JAUCE DE MISSION + TIMELINE DE MINUTES ────────────────────── */}
      <section className="panneau space-y-2 p-3">
        <div className="flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-widest text-zinc-500">Timeline — {MINUTES_ASSAUT} minutes</p>
          <p className="chiffres text-xs text-zinc-400">zones nettoyées {zonesNettoyees}/{ZONES_ASSAUT.length} · {ciblesRestantes} cibles</p>
        </div>
        <div className="flex gap-1.5">
          {Array.from({ length: MINUTES_ASSAUT }, (_, i) => i + 1).map((m) => (
            <span key={m} className={`chanfrein flex h-9 flex-1 items-center justify-center text-xs font-bold ${m < minute ? 'bg-zinc-800 text-zinc-500' : m === minute ? 'bg-[#F5B82E] text-black' : 'bg-zinc-950 text-zinc-600'}`}>
              {m}
            </span>
          ))}
        </div>
        <label className="flex min-h-[44px] items-center gap-2 text-xs text-zinc-400">
          <input type="checkbox" checked={zoomBoss} onChange={(e) => setZoomBoss(e.target.checked)} className="h-4 w-4 accent-amber-500" />
          Zoom avant boss — danger passif −{TAXE_BOSS_PA} PA / minute (zones non nettoyées)
        </label>
        {/* Horloge des incidents : 1 minute = 1 incident majeur (dilemme) */}
        <div className="rounded-lg border border-amber-700/50 bg-amber-950/20 p-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-400">
            <Timer className="h-3.5 w-3.5" aria-hidden /> Incident de la minute {minute}
          </p>
          <p className="mt-1 text-sm font-semibold text-white">{incident.titre}</p>
          <p className="mt-0.5 text-xs text-zinc-300">{incident.dilemme}</p>
        </div>
        <button
          type="button"
          onClick={() => setTiroirTaxe(true)}
          className="bouton-primaire chanfrein min-h-[48px] w-full text-sm font-bold uppercase tracking-widest active:brightness-90"
        >
          Fin de la minute {minute} — riposte de la horde
        </button>
        <p className="text-[11px] text-zinc-600">
          Coûts PE/Overdrives : coût standard UNE FOIS PAR MINUTE (pas ×6) · aucune action mineure en plus de l'action majeure (décision MJ).
        </p>
      </section>

      {/* ─── CARTE DES ZONES + COCHES (aucun PS/PA/CdF hostile) ────────── */}
      <section className="space-y-2">
        <p className="text-[11px] uppercase tracking-widest text-zinc-500">Carte des zones — même zone = contact, adjacente = moyenne, 2 zones = longue, 3+ = lointaine</p>
        <div className="grid grid-cols-2 gap-1.5">
          {ZONES_ASSAUT.map((z, i) => {
            const es = zones[z.id] ?? [];
            const nettoyee = es.every((e) => e.coches >= COCHES_PAR_TYPE[e.type]);
            return (
              <div
                key={z.id}
                role="button"
                tabIndex={0}
                onClick={() => { setZoneCible(z.id); setCibleId(null); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { setZoneCible(z.id); setCibleId(null); } }}
                className={`panneau p-2 text-left ${zoneCible === z.id ? 'border-neon-cyan/60' : ''}`}
              >
                <p className="text-xs font-bold text-white">
                  {z.nom} {nettoyee && <span className="text-neon-cyan">· nettoyée</span>}
                </p>
                <p className="text-[10px] text-zinc-500">
                  → {z.connexions.map((c) => ZONES_ASSAUT.find((zz) => zz.id === c)?.nom).join(', ')} ({libellePorte(z.id, z.connexions[0] ?? z.id)})
                </p>
                <div className="mt-1 space-y-0.5">
                  {es.map((e) => {
                    const max = COCHES_PAR_TYPE[e.type];
                    const tombe = e.coches >= max;
                    return (
                      <div key={e.id} className="flex items-center justify-between gap-1">
                        <span className={`truncate text-[11px] ${tombe ? 'text-zinc-600 line-through' : 'text-zinc-300'}`}>
                          {e.nom} ({e.type})
                        </span>
                        {/* v29 fix devops : coches = VRAIS toggles ≥ 44px qui
                            mettent à jour `coches` (Math.min(max)) — l'ancienne
                            pastille ne modifiait RIEN (clic muet) et les <button>
                            imbriqués dans une carte <button> loguaient
                            validateDOMNesting. */}
                        <span className="flex gap-1" aria-label={`${e.coches}/${max} coches`}>
                          {Array.from({ length: max }, (_, k) => (
                            <button
                              key={k}
                              type="button"
                              aria-label={`Marquer la coche ${k + 1} de ${e.nom}`}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                // coche OU décoche (toggle) — borné au max du type
                                setZones((prev) => ({
                                  ...prev,
                                  [z.id]: (prev[z.id] ?? []).map((en) => en.id === e.id
                                    ? { ...en, coches: en.coches === k + 1 ? k : Math.min(max, k + 1) }
                                    : en),
                                }));
                              }}
                              className={`h-6 w-6 border text-center text-[10px] leading-6 ${k < e.coches ? 'border-neon-cyan bg-neon-cyan/40 text-neon-cyan' : tombe ? 'border-zinc-700' : 'border-zinc-500'}`}
                            >
                              {k < e.coches ? '×' : ''}
                            </button>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── MODULE DE FRAPPE (moteur réel, hud-brackets) ───────────────── */}
      <section className="hud-brackets space-y-2.5 border border-neon-cyan/30 bg-zinc-900/70 p-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xs uppercase tracking-widest text-neon-cyan">Frappe de masse</h2>
          <p className="text-[10px] text-zinc-600">touches = 1 coche · +1 si Moy. ≥ {SEUIL_DEUX_COCHES} OU {EXCEDENT_LOURD}+ excédentaires OU lourd</p>
        </div>
        {arme && (
          <p className="text-xs text-zinc-400">
            Arme : <b className="text-white">{arme.nom}</b> <span className="chiffres ml-1.5 rounded bg-zinc-800 px-1 text-[10px]">Moy. {moyenneDegats(character, arme)}</span>
            {cible && <> · cible : <b className="text-neon-gold">{cible.nom}</b> ({cible.type} — {cochesRestantes} coches restantes)</>}
          </p>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {armesEquipees.map((a) => (
            <button key={a.id} type="button" onClick={() => setArmeId(a.id)}
              className={`min-h-[44px] shrink-0 rounded-lg border px-2.5 text-xs ${arme?.id === a.id ? 'border-neon-cyan text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}>
              {a.nom}
            </button>
          ))}
          {armesEquipees.length === 0 && <p className="text-xs text-zinc-500">Aucune arme équipée — onglet Armurerie.</p>}
        </div>
        <button
          type="button"
          onClick={frapper}
          disabled={!arme || !cible}
          className="bouton-primaire chanfrein min-h-[56px] w-full text-base font-bold uppercase tracking-widest disabled:opacity-40 active:brightness-90"
        >
          Frapper ({cible ? cible.nom : 'choisis une cible'})
        </button>
      </section>

      {/* ── RÉSULTAT DE FRAPPE EN BOTTOM SHEET ─────────────────────────── */}
      {feuilleResultat && jet && prep && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="dialog" aria-modal onClick={() => setFeuilleResultat(false)}>
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="w-full max-w-md space-y-2 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Frappe de masse — difficulté {DIFFICULTE_MASSE}</p>
              <button type="button" aria-label="Fermer" onClick={() => setFeuilleResultat(false)} className="h-10 w-10 text-zinc-400 active:text-white"><X className="h-5 w-5" /></button>
            </div>
            {resultatFrappe && (
              <>
                <p className={`text-2xl font-bold ${resultatFrappe.touche ? 'text-neon-cyan' : 'text-zinc-500'}`}>
                  {resultatFrappe.touche ? 'Touché !' : 'Raté'} — {resultatFrappe.reussites} réussites
                </p>
                <p className="chiffres text-sm text-white">{resultatFrappe.coches} coche(s) sur {cible?.nom}</p>
                <ul className="space-y-0.5 text-[11px] text-zinc-500">
                  {resultatFrappe.raison.map((r, i) => <li key={i}>· {r}</li>)}
                </ul>
                {resultatFrappe.touche && (
                  <button type="button" onClick={marquerCoches} className="bouton-primaire chanfrein min-h-[48px] w-full text-sm font-bold">
                    Marquer {resultatFrappe.coches} coche(s)
                  </button>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}

      {/* ── TIROIR : TAXE DE HORDE — CHOIX DU JOUEUR (décision MJ) ─────── */}
      {tiroirTaxe && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70" role="dialog" aria-modal onClick={() => setTiroirTaxe(false)}>
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="w-full max-w-md space-y-3 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-widest text-zinc-500">Fin de la minute {minute} — contrepartie de horde</p>
              <button type="button" aria-label="Fermer" onClick={() => setTiroirTaxe(false)} className="h-10 w-10 text-zinc-400 active:text-white"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-zinc-400">
              {ciblesRestantes} cibles encore debout — taxe subie : <b className="chiffres text-white">{degatsHorde(ciblesRestantes)}</b> (CdF absorbe le reste via le moteur).
              Le choix appartient au joueur (décision MJ).
            </p>
            <button type="button" onClick={payerTaxe} className="min-h-[48px] w-full rounded-lg border border-red-900 text-sm font-bold text-red-300 active:bg-red-900/40">
              Encaisser la taxe (dégâts fixes aux PA)
            </button>
            <button type="button" onClick={esquiverTaxe} className="bouton-primaire chanfrein min-h-[48px] w-full text-sm font-bold">
              Esquiver — dépenser {PE_ESQUIVE} PE
            </button>
            {resultatTaxe && (
              <p className="chiffres rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-400">
                PA {character.jauges.pa.current} · PS {character.jauges.ps.current}
                {resultatTaxe.armureFoldedAuto && ' · armure foldée (0 PA)'}
              </p>
            )}
          </motion.div>
        </motion.div>
      )}

      {/* TOAST discret auto-dismiss (fix devops — jamais alert()) */}
      <Toast message={toast} onClear={() => setToast('')} />
    </main>
  );
}
