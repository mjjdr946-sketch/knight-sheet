'use client';

/**
 * Slim HUD (v29 LOT 2, kit UI/UX — maquette « shell ») : ~92px.
 * • Rangée 1 : identité compacte (nom · classe · palier), scellement, menu
 *   compte, bouton « Encaisser » (calculateur avec APERÇU LIVE Brut − CdF →
 *   PA → débordement PS + toggle Perce-armure).
 * • Rangée 2 : 4 jauges PS / PA / PE / ESP en 1 TAP → tiroir (bottom sheet)
 *   avec le réglage +/− complet. Badge doré +N si DÉPASSEMENT.
 * • Héroïsme vit dans le tiroir ESP (5e jauge, réglage discret).
 * Aucun calcul local : les valeurs viennent des dérivées du moteur ; l'aperçu
 * de dégâts vient du moteur PUR applyDamage().
 */
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, LogOut, Shield } from 'lucide-react';
import Gauge from './Gauge';
import { useCharacterStore } from '@/store/characterStore';
import { palierPuissance } from '../../src/engine/stats';
import { applyDamage } from '../../src/engine/damage';
import type { Character } from '../../src/types/character';

type CleTiroir = 'ps' | 'pa' | 'pe' | 'pes' | null;
/** Clé de jauge dans character.jauges — type défini localement (types/character n'en exporte pas). */
type CleJauge = 'ps' | 'pa' | 'pe' | 'pes' | 'heroisme';

export default function GaugeBar() {
  const character = useCharacterStore((s) => s.character);
  const derived = useCharacterStore((s) => s.derived);
  const ajusterJauge = useCharacterStore((s) => s.ajusterJauge);
  const pathname = usePathname();
  const [tiroir, setTiroir] = useState<CleTiroir>(null);
  const [calcDmg, setCalcDmg] = useState(false);

  // MICRO-HOTFIX conservé (it. 7/11) : la fiche neutre n'est PAS un chevalier.
  const ficheReelle = character.id !== 'aucune' && character.nom !== '';

  if (!ficheReelle) {
    // En-tête allégé : bienvenue + lien assistant, zéro jauge factice
    const nom = typeof window !== 'undefined' ? localStorage.getItem('knight-compte') : null;
    return (
      <header className="lisere-header safe-top sticky top-0 z-40 shrink-0 bg-zinc-950/95 backdrop-blur">
        <p className="text-center text-xs text-zinc-400">
          Bienvenue, <b className="text-white">{nom ?? 'chevalier'}</b> — crée ton premier chevalier
        </p>
        {pathname !== '/personnage/creation' && (
          <a
            href="/personnage/creation"
            className="mx-auto my-1.5 block w-fit rounded-lg border border-neon-cyan/40 bg-neon-cyan/10 px-3 py-1.5 text-xs font-bold text-neon-cyan active:bg-neon-cyan/20"
          >
            + Créer mon premier chevalier
          </a>
        )}
        <CompteMenu />
      </header>
    );
  }

  // 4 jauges du HUD (kit) — Héroïsme rejoint le tiroir ESP
  const jauges: { cle: CleTiroir; nom: string; cur: number; max: number }[] = [
    { cle: 'ps', nom: 'PS', cur: character.jauges.ps.current, max: derived.ps.max },
    { cle: 'pa', nom: 'PA', cur: character.jauges.pa.current, max: derived.pa.max },
    { cle: 'pe', nom: 'PE', cur: character.jauges.pe.current, max: derived.pe.max },
    { cle: 'pes', nom: 'ESP', cur: character.jauges.pes.current, max: derived.pes.max },
  ];

  const gDuTiroir: Record<Exclude<CleTiroir, null>, { nom: string; max: number; jauge: 'ps' | 'pa' | 'pe' | 'espoir'; cleJauge: CleJauge }> = {
    ps: { nom: 'PS', max: derived.ps.max, jauge: 'ps', cleJauge: 'ps' },
    pa: { nom: 'PA', max: derived.pa.max, jauge: 'pa', cleJauge: 'pa' },
    pe: { nom: 'PE', max: derived.pe.max, jauge: 'pe', cleJauge: 'pe' },
    pes: { nom: 'Espoir', max: derived.pes.max, jauge: 'espoir', cleJauge: 'pes' },
  };

  return (
    <header className="lisere-header safe-top sticky top-0 z-40 shrink-0 bg-zinc-950/95 backdrop-blur">
      {/* ── Rangée 1 : identité compacte ─────────────────────────────── */}
      <p className="flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-widest text-zinc-500">
        {character.nom} · {character.metaArmor.modele}
        <span className="chiffres rounded border border-zinc-700 px-1" title="Palier de puissance (PG cumulés)">
          {palierPuissance(character.gloire).rang}
        </span>
        {character.scelle && <Lock className="h-3 w-3 text-neon-gold" aria-label="Fiche scellée — édition bloquée" />}
        <CompteMenu />
      </p>

      {/* Desktop (≥1024px) : dérivées affichées en dur dans le header (prompt v9 §2) */}
      <div className="hidden justify-center gap-4 border-b border/50 py-1 text-xs lg:flex">
        <span className="text-zinc-400">Défense <b className="text-white">{derived.defense}</b></span>
        <span className="text-zinc-400">Réaction <b className="text-white">{derived.reaction}</b></span>
        <span className="text-zinc-400">Initiative <b className="text-white">{derived.initiative}</b></span>
        <span className="text-zinc-400">Contacts <b className="text-white">{derived.contacts}</b></span>
        <span className="text-zinc-400">CdF <b className="text-white">{derived.cdf}</b></span>
      </div>

      {/* ── Rangée 2 : 4 jauges en 1 TAP → tiroirs ───────────────────── */}
      <div className="mx-auto flex max-w-md items-stretch gap-1.5 overflow-x-auto px-2 py-1.5 lg:max-w-4xl lg:overflow-visible [&>*]:lg:flex-1">
        {jauges.map((j) => (
          <JaugeHud
            key={j.cle}
            nom={j.nom}
            cur={j.cur}
            max={j.max}
            ouvrir={() => setTiroir(j.cle)}
          />
        ))}
        {/* Bouton Encaisser — calculateur à APERÇU LIVE (moteur pur) */}
        <button
          type="button"
          onClick={() => setCalcDmg(true)}
          className="chanfrein flex min-h-[44px] flex-col items-center justify-center gap-0.5 bg-[#F5B82E] px-2 text-[10px] font-bold uppercase tracking-wider text-black active:brightness-90"
        >
          <Shield className="h-4 w-4" strokeWidth={2.2} aria-hidden />
          Encaisser
        </button>
      </div>

      {/* Bandeau d'état (agonie / désespoir) — lecture directe du moteur */}
      {derived.etatAgonie && (
        <p className="bg-red-900/60 py-0.5 text-center text-xs font-semibold uppercase tracking-widest text-red-300">
          À l'agonie — règle p.90
        </p>
      )}
      {derived.malusDesespoir > 0 && (
        <p className="bg-amber-900/40 py-0.5 text-center text-xs text-amber-300">
          Désespoir : −{derived.malusDesespoir} dé à tous les jets (règle p.96)
        </p>
      )}

      {/* ── Tiroirs de jauges (bottom sheets) ────────────────────────── */}
      <AnimatePresence>
        {tiroir && (
          <motion.div
            key="tiroir-jauge"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
            role="dialog"
            aria-modal
            onClick={() => setTiroir(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              className="w-full max-w-md rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="mb-3 text-center text-xs uppercase tracking-widest text-zinc-500">Réglage — {gDuTiroir[tiroir as Exclude<CleTiroir, null>].nom}</p>
              <div className="flex justify-center">
                <Gauge
                  nom={gDuTiroir[tiroir as Exclude<CleTiroir, null>].nom}
                  current={character.jauges[gDuTiroir[tiroir as Exclude<CleTiroir, null>].cleJauge].current}
                  max={gDuTiroir[tiroir as Exclude<CleTiroir, null>].max}
                  jauge={gDuTiroir[tiroir as Exclude<CleTiroir, null>].jauge}
                  onDelta={(d) => ajusterJauge(gDuTiroir[tiroir as Exclude<CleTiroir, null>].cleJauge, d)}
                />
              </div>
              {/* Héroïsme : 5e jauge, réglage discret dans le tiroir ESP */}
              {tiroir === 'pes' && (
                <div className="mt-3 border-t border-zinc-800 pt-3">
                  <p className="mb-2 text-center text-[11px] uppercase tracking-widest text-zinc-600">Héroïsme</p>
                  <div className="flex justify-center">
                    <Gauge nom="Héroïsme" current={character.jauges.heroisme.current} max={6} jauge="heroisme" onDelta={(d) => ajusterJauge('heroisme', d)} />
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => setTiroir(null)}
                className="bouton-primaire chanfrein mt-4 min-h-[48px] w-full text-sm font-bold"
              >
                Terminer
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Tiroir « Encaisser dégâts » — aperçu LIVE du moteur ──────── */}
      <AnimatePresence>
        {calcDmg && <TiroirDegats character={character} cdf={derived.cdf} fermer={() => setCalcDmg(false)} />}
      </AnimatePresence>
    </header>
  );
}

/** Jauge compacte du HUD — AFFICHAGE seul, tap → tiroir. Badge +N si dépassement. */
function JaugeHud({ nom, cur, max, ouvrir }: { nom: string; cur: number; max: number; ouvrir: () => void }) {
  const ratio = max > 0 ? Math.min(1, cur / max) : 0;
  const depasse = cur > max;
  const couleur = { PS: 'bg-gauge-ps', PA: 'bg-gauge-pa', PE: 'bg-gauge-pe', ESP: 'bg-gauge-espoir' }[nom];
  return (
    <button
      type="button"
      onClick={ouvrir}
      aria-label={`Ouvrir le réglage de ${nom}`}
      className="panneau relative min-h-[44px] min-w-[72px] flex-1 px-2 py-1 text-left"
    >
      <span className="flex items-baseline justify-between text-[10px] font-medium uppercase tracking-wider text-zinc-500">
        {nom}
        {depasse && (
          <b className="chiffres rounded bg-[#F5B82E] px-1 text-[10px] text-black" title="Dépassement du maximum">
            +{cur - max}
          </b>
        )}
      </span>
      <span className="chiffres text-sm font-bold text-white">
        {cur}<span className="text-xs font-medium text-zinc-500">/{max}</span>
      </span>
      <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-zinc-800">
        <span className={`block h-full rounded-full ${couleur}`} style={{ width: `${ratio * 100}%` }} />
      </span>
    </button>
  );
}

/** Tiroir « Encaisser dégâts » — APERÇU LIVE Brut − CdF → PA → débordement PS (moteur pur). */
function TiroirDegats({ character, cdf, fermer }: { character: Character; cdf: number; fermer: () => void }) {
  const subirDegats = useCharacterStore((s) => s.subirDegats);
  const [degats, setDegats] = useState(10);
  const [perce, setPerce] = useState(false);
  // APERÇU : applyDamage est PUR (aucun set, aucun PUT) — calcul centralisé.
  const apercu = applyDamage(character, { degats, perceArmure: perce ? 999 : 0 });

  return (
    <motion.div
      key="tiroir-dmg"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
      role="dialog"
      aria-modal
      onClick={fermer}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="w-full max-w-md space-y-3 rounded-t-2xl border border-zinc-700 bg-zinc-950 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-xs uppercase tracking-widest text-zinc-500">Encaisser des dégâts (p.90, 129-131)</p>

        {/* Dégâts bruts : stepper grand confort */}
        <div className="flex items-center justify-center gap-2">
          <button type="button" aria-label="Retirer 1 dégât" onClick={() => setDegats((d) => Math.max(0, d - 1))} className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">−</button>
          <span className="chiffres w-16 text-center text-2xl font-bold text-white">{degats}</span>
          <button type="button" aria-label="Ajouter 1 dégât" onClick={() => setDegats((d) => d + 1)} className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">+</button>
        </div>

        {/* Toggle Perce-armure (pilule custom) */}
        <button
          type="button"
          role="switch"
          aria-checked={perce}
          onClick={() => setPerce((p) => !p)}
          className={`mx-auto flex min-h-[44px] items-center gap-2 rounded-full border px-3 text-xs ${perce ? 'border-neon-cyan bg-neon-cyan/15 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}
        >
          <span className={`h-4 w-7 rounded-full p-0.5 transition-colors ${perce ? 'bg-neon-cyan/60' : 'bg-zinc-700'}`}>
            <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${perce ? 'translate-x-3' : ''}`} />
          </span>
          Perce-armure (PA ignorés)
        </button>

        {/* APERÇU LIVE — résolution du livre : Brut → CdF → PA → PS */}
        <div className="panneau space-y-1 p-2.5 text-sm">
          <p className="chiffres text-zinc-400">Brut <b className="text-white">{degats}</b> − CdF <b className="text-white">{cdf}</b> → <b className="chiffres text-white">{apercu.degatsApresCdF}</b> restants</p>
          <p className="chiffres text-zinc-400">− PA encaissés <b className="text-white">{apercu.degatsSurPA}</b> → débordement PS <b className="text-white">{apercu.degatsSurPS}</b></p>
          <p className="chiffres text-xs text-zinc-500">
            Secousse dans l'armure : −{apercu.psPerdusTranche} PS (tranches de 5 — p.130)
            {apercu.armureFoldedAuto && <b className="ml-1 text-neon-gold"> · armure FOLDÉE à 0 PA</b>}
          </p>
          <p className="chiffres text-xs text-zinc-500">
            Prévision : PA {character.jauges.pa.current} → <b className="text-white">{apercu.nouvellesJauges.pa}</b> · PS {character.jauges.ps.current} → <b className="text-white">{apercu.nouvellesJauges.ps}</b>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={fermer} className="min-h-[48px] rounded-lg border border-zinc-700 text-xs text-zinc-300 active:bg-zinc-800">
            Annuler
          </button>
          <button
            type="button"
            onClick={() => { subirDegats({ degats, perceArmure: perce ? 999 : 0 }); fermer(); }}
            className="bouton-primaire min-h-[48px] text-sm font-bold"
          >
            Porter les dégâts
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Menu Compte (prompt v14 §2) : changer de compte (sans re-saisir le sas) ou se déconnecter. */
function CompteMenu() {
  const [ouvert, setOuvert] = useState(false);
  const nom = typeof window !== 'undefined' ? localStorage.getItem('knight-compte') : null;
  return (
    <span className="relative ml-2">
      <button type="button" onClick={() => setOuvert((o) => !o)} className="rounded border border-zinc-700 px-1.5 text-[10px] text-zinc-400">
        {nom ?? 'compte'} ▾
      </button>
      {ouvert && (
        <span className="absolute left-1/2 top-full z-50 mt-1 flex w-44 -translate-x-1/2 flex-col rounded-lg border border-zinc-700 bg-zinc-950 shadow-xl">
          <a href="/quijoue" className="border-b border-zinc-800 px-2 py-2 text-[11px] text-zinc-200">Changer de compte</a>
          <button
            type="button"
            onClick={() => {
              // purge du cookie de session (côté serveur via /api/logout) + local
              fetch('/api/logout', { method: 'POST' }).finally(() => {
                localStorage.removeItem('knight-compte');
                window.location.href = '/login';
              });
            }}
            className="flex items-center gap-1.5 px-2 py-2 text-left text-[11px] text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden /> Se déconnecter
          </button>
        </span>
      )}
    </span>
  );
}
