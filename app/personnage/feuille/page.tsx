'use client';

/**
 * Onglet 📜 Feuille (prompt v8 livrable 4) : regroupe Attributs, Méta-armure
 * et Identité en accordéons repliés par défaut (une seule route à scroller).
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AttributsPage from '../attributs/page';
import IdentitePage from '../identite/page';
import Accordion from '../../../components/ui/Accordion';
import { useCharacterStore } from '@/store/characterStore';
import { validerEquipement } from '@/engine/equipement';
import { useCinematique } from '../../../components/ui/ResultatAnime';
import { valeurChevalier, palierPuissance } from '@/engine/stats';
import { LIBELLES_ASPECTS, LIBELLES_TRAITS, groupesTriParAspect } from '@/data/traits';
import { Dices } from 'lucide-react';

/**
 * v29 LOT 4 (kit) — GRILLE DE JEU : dérivées + 5 ASPECTS en grilles 3 col,
 * badge OD (diode) sur les traits dotés d'Overdrives ; TAP sur une carac →
 * lanceur de dés pré-rempli (/personnage/des?base=X — zéro calcul, valeurs
 * du moteur et du personnage uniquement).
 */
function GrilleJeu() {
  const character = useCharacterStore((s) => s.character);
  const derived = useCharacterStore((s) => s.derived);
  const router = useRouter();
  const odParTrait = character.overdrives.reduce<Record<string, number>>((acc, o) => {
    acc[o.trait] = (acc[o.trait] ?? 0) + o.niveau;
    return acc;
  }, {});
  return (
    <section className="space-y-2">
      {/* Dérivées (lecture seule — moteur) */}
      <div className="panneau flex items-center justify-around px-2 py-1.5">
        {[
          { label: 'Déf', v: derived.defense },
          { label: 'Réa', v: derived.reaction },
          { label: 'Init', v: derived.initiative },
          { label: 'CdF', v: derived.cdf },
          { label: 'Contacts', v: derived.contacts },
        ].map((d) => (
          <span key={d.label} className="text-[11px] text-zinc-500">{d.label} <b className="chiffres text-sm text-white">{d.v}</b></span>
        ))}
      </div>
      {/* 5 aspects en grilles 3 col — chaque trait TAP → lanceur pré-rempli */}
      <div className="grid grid-cols-3 gap-1.5">
        {groupesTriParAspect().map((g) => (
          <div key={g.aspect} className="panneau p-1.5">
            <p className="text-[10px] uppercase tracking-widest text-neon-cyan">{LIBELLES_ASPECTS[g.aspect]} <b className="chiffres text-zinc-300">{character.aspects[g.aspect]}</b></p>
            <div className="mt-1 flex flex-wrap gap-1">
              {g.traits.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => router.push(`/personnage/des?base=${t}`)}
                  className="flex min-h-[40px] items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-1.5 text-[11px] text-zinc-300 active:border-neon-cyan/60"
                  title={`Lancer un jet de ${LIBELLES_TRAITS[t]}`}
                >
                  {LIBELLES_TRAITS[t]} <b className="chiffres text-white">{character.traits[t]}</b>
                  {/* badge OD (diode + niveau) sur les traits dotés d'Overdrives */}
                  {(odParTrait[t] ?? 0) > 0 && (
                    <span className="flex items-center gap-0.5 rounded bg-neon-cyan/15 px-1 text-[9px] text-neon-cyan" title="Overdrive">
                      <span className="h-1.5 w-1.5 bg-neon-cyan" />+{odParTrait[t]}
                    </span>
                  )}
                  <Dices className="h-3 w-3 text-zinc-600" aria-hidden />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Widget XP/PG (v28 E8) : DEUX monnaies — XP (progression, p.108) et PG
 * (équipement) ; journal étiqueté par monnaie ; paliers 150/200/250 = PG. */
function XpWidget() {
  const gloire = useCharacterStore((s) => s.character.gloire);
  const experience = useCharacterStore((s) => s.character.experience);
  const ajouterXP = useCharacterStore((s) => s.ajouterXP);
  const ajouterPG = useCharacterStore((s) => s.ajouterPG);
  const journalRef = useCharacterStore((s) => s.character.xpJournal); // selector STABLE (zustand v5 : pas de ?? [] dans le selector)
  const journal = journalRef ?? [];
  const [pts, setPts] = useState(10);
  // v29 LOT 4 (kit) : TOAST discret — jamais alert()
  const [toast, setToast] = useState('');

  const ajouterXp = () => {
    ajouterXP(pts, 'session');
    setToast(`+${pts} XP de progression (aspects 5×, traits 2× — p.108)`);
  };

  const ajouterPg = () => {
    const paliers = ajouterPG(pts, 'session');
    if (paliers.length > 0) {
      setToast(`Palier franchi : ${paliers.join(', ')} PG — évolution réclamable dans la section Méta-Armure (⚔ Combat) !`);
    } else {
      setToast(`+${pts} PG d'équipement (total ${gloire + pts})`);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
      <p className="text-xs uppercase tracking-widest text-zinc-500">Progression & équipement</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-neon-cyan/30 bg-zinc-950 px-2 py-1.5">
          <p className="text-[11px] uppercase text-zinc-500">XP (progression)</p>
          <p className="text-xl font-bold text-neon-cyan">{experience ?? 0} XP</p>
        </div>
        <div className="rounded-lg border border-neon-gold/30 bg-zinc-950 px-2 py-1.5">
          <p className="text-[11px] uppercase text-zinc-500">PG (équipement)</p>
          <p className="text-xl font-bold text-neon-gold">{gloire} PG</p>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        <input type="number" min={1} value={pts} onChange={(e) => setPts(Number(e.target.value) || 0)}
          className="min-h-[48px] w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white" />
        <button type="button" onClick={ajouterXp} className="min-h-[48px] flex-1 rounded-lg bg-neon-cyan/20 text-sm font-bold text-neon-cyan active:bg-neon-cyan/30">
          + XP
        </button>
        <button type="button" onClick={ajouterPg} className="min-h-[48px] flex-1 rounded-lg bg-neon-gold/20 text-sm font-bold text-neon-gold active:bg-neon-gold/30">
          + PG
        </button>
      </div>
      <p className="mt-1 text-[11px] text-zinc-600">Traits : 2 × score visé · Aspects : 5 × score visé (p.108) · Paliers d'évolution : 150 / 200 / 250 PG.</p>
      {journal.length > 0 && (
        <div className="mt-2 space-y-0.5">
          {journal.slice(-5).reverse().map((j, i) => (
            <p key={i} className="text-[11px] text-zinc-500">
              {j.points >= 0 ? '+' : ''}{j.points} {j.monnaie === 'xp' ? 'XP' : 'PG'}{j.paliers.length > 0 ? ` — palier ${j.paliers.join('/')} franchi` : ''} · {j.note}
            </p>
          ))}
        </div>
      )}
      {/* TOAST discret (kit : jamais alert()) */}
      {toast && (
        <button type="button" onClick={() => setToast('')} className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-left text-[11px] text-zinc-200" role="status">
          {toast}
        </button>
      )}
    </div>
  );
}

export default function FeuillePage() {
  const scelle = useCharacterStore((s) => s.character.scelle);
  const [cinematique, setCinematique] = useCinematique(); // prompt v11 §3 : réglages
  const deverrouiller = useCharacterStore((s) => s.deverrouiller);
  const sceller = useCharacterStore((s) => s.sceller);
  const [modalDeverrouiller, setModalDeverrouiller] = useState(false);
  const [modalSceller, setModalSceller] = useState(false);
  const character = useCharacterStore((s) => s.character);
  // v29 LOT 1 §2 : filtre par type des équipements possédés
  const [filtreEquip, setFiltreEquip] = useState<'tous' | 'contact' | 'tir' | 'modules'>('tous');
  // v29 LOT 1 §2 : retour d'action équiper/déséquiper VISIBLE depuis la Feuille
  const equiperArme = useCharacterStore((s) => s.equiperArme);
  const [messageEquip, setMessageEquip] = useState('');
  // v29 LOT 4 (kit) : DEUX SOUS-ONGLETS — Fiche de jeu (défaut) / Évolution & Réglages
  const [sousOnglet, setSousOnglet] = useState<'fiche' | 'evolution'>('fiche');
  const barreOnglets = (
    <div className="chanfrein mb-3 flex overflow-hidden border border-zinc-700 bg-zinc-950 text-xs font-bold uppercase tracking-widest">
      {([['fiche', 'Fiche de jeu'], ['evolution', 'Évolution & Réglages']] as const).map(([cle, libelle]) => (
        <button
          key={cle}
          type="button"
          onClick={() => setSousOnglet(cle)}
          className={`min-h-[48px] flex-1 ${sousOnglet === cle ? 'bg-[#F5B82E] text-black' : 'text-zinc-400 active:bg-zinc-800'}`}
        >
          {libelle}
        </button>
      ))}
    </div>
  );
  return (
    <main className="mx-auto max-w-md lg:max-w-2xl px-3 pb-24 pt-4">
      <h1 className="font-display mb-3 text-xl text-neon-cyan">
        Feuille {scelle && <span className="text-sm text-neon-gold">⊘ scellée</span>}
      </h1>
      {barreOnglets}
      {/* ─── v29 LOT 4 : SOUS-ONGLET « ÉVOLUTION & RÉGLAGES » ───────────
           (scellement, XP/PG + historique, cinématique, valeur du chevalier) */}
      {sousOnglet === 'evolution' && (<>
      {/* it. 24 §1 : bouton SCELLER — sans lui, une fiche déverrouillée ne peut
      plus jamais reverrouiller (trou signalé par NunnuN à la recette 22-bis).
      Symétrique du déverrouillage : modale de confirmation custom. */}
      {!scelle && !modalSceller && (
        <button
          type="button"
          onClick={() => setModalSceller(true)}
          className="mb-3 min-h-[48px] w-full rounded-lg border border-neon-gold/50 text-xs text-neon-gold active:bg-neon-gold/10"
        >
          ⊘ Sceller la fiche
        </button>
      )}
      {!scelle && modalSceller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-zinc-700 bg-zinc-950 p-4">
            <p className="font-display text-sm text-neon-gold">⊘ Sceller la fiche</p>
            <p className="text-xs text-zinc-400">
              La fiche passe en lecture seule d'édition — les achats restent possibles.
            </p>
            <button type="button" onClick={() => { sceller(); setModalSceller(false); }}
              className="min-h-[48px] w-full rounded-lg border border-neon-gold/40 bg-neon-gold/10 text-xs font-bold text-neon-gold active:bg-neon-gold/20">
              Confirmer le scellement
            </button>
            <button type="button" onClick={() => setModalSceller(false)}
              className="min-h-[48px] w-full rounded-lg border border-zinc-700 text-xs text-zinc-300 active:bg-zinc-800">
              Annuler
            </button>
          </div>
        </div>
      )}
      {scelle && !modalDeverrouiller && (
        <button
          type="button"
          onClick={() => setModalDeverrouiller(true)}
          className="mb-3 min-h-[48px] w-full rounded-lg border border-neon-gold/50 text-xs text-neon-gold active:bg-neon-gold/10"
        >
          ⊡ Déverrouiller l'édition
        </button>
      )}
      {scelle && modalDeverrouiller && (
        // IT. 21 §1 : modale CUSTOM avec le texte attendu (avant : un
        // confirm() natif invisible en mobile + un bouton sans action réelle)
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-zinc-700 bg-zinc-950 p-4">
            <p className="font-display text-sm text-neon-gold">⊡ Déverrouiller l'édition</p>
            <p className="text-xs text-zinc-400">
              La fiche redevient modifiable — les achats d'équipement restent payés.
            </p>
            <button type="button" onClick={() => { deverrouiller(); setModalDeverrouiller(false); }}
              className="min-h-[48px] w-full rounded-lg border border-neon-cyan/40 bg-neon-cyan/10 text-xs font-bold text-neon-cyan active:bg-neon-cyan/20">
              Confirmer le déverrouillage
            </button>
            <button type="button" onClick={() => setModalDeverrouiller(false)}
              className="min-h-[48px] w-full rounded-lg border border-zinc-700 text-xs text-zinc-300 active:bg-zinc-800">
              Annuler
            </button>
          </div>
        </div>
      )}
      {/* Réglages (prompt v11 §3) : animation Cinématique ON par défaut */}
      <label className="flex min-h-[48px] items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-300">
        <span>▸ Cinématique (flash/vibration au jet)</span>
        <input type="checkbox" checked={cinematique} onChange={(e) => setCinematique(e.target.checked)} className="h-5 w-5 accent-cyan-400" />
      </label>
      <XpWidget />
      <ValeurChevalier />
      </>)}
      {/* ─── v29 LOT 4 : SOUS-ONGLET « FICHE DE JEU » (défaut) ───────────
           dérivées + 5 aspects grilles 3 col + badge OD + tap carac →
           lanceur de dés pré-rempli ; équipements possédés ; armure lecture */}
      {sousOnglet === 'fiche' && (<>
      <GrilleJeu />
      {/* v27 §2 (recette S17) : les capacités quittent la Feuille — elles vivent en ⚔ Combat */}
      {/* v27 §2 (recette S13) : équipements possédés — armes + modules installés,
          avec filtre par type ; le catalogue à acheter reste en ⚒ Équipement. */}
      <div className="space-y-3">
        <Accordion titre="Équipements possédés" compteur={character.armes.length + character.modules.length} accent="cyan">
          {/* v29 LOT 1 §2 : bandeau de retour équiper/déséquiper (visible, collant) */}
          {messageEquip && (
            <p role="status" className="sticky top-0 z-10 rounded-lg border border-neon-cyan/40 bg-zinc-950/95 p-2 text-xs text-neon-cyan">
              {messageEquip}
            </p>
          )}
          <div className="space-y-2">
            <div className="flex gap-1.5">
              {(['tous', 'contact', 'tir', 'modules'] as const).map((f) => (
                <button key={f} type="button" onClick={() => setFiltreEquip(f)}
                  className={`min-h-[44px] flex-1 rounded-lg border px-2 text-xs ${filtreEquip === f ? 'border-neon-cyan bg-neon-cyan/10 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}>
                  {f === 'tous' ? 'Tous' : f === 'contact' ? 'Contact' : f === 'tir' ? 'Tir' : 'Modules'}
                </button>
              ))}
            </div>
            // v29 LOT 1 §2 (bug recette) : filtre « tir » ↔ type 'distance' (mapping du modèle)
            {character.armes.filter((a) => filtreEquip === 'tous' || a.type === (filtreEquip === 'tir' ? 'distance' : filtreEquip)).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-white">{a.nom}</p>
                  <span className={`text-[10px] uppercase ${a.equipee ? 'text-neon-cyan' : 'text-zinc-500'}`}>{a.equipee ? 'équipée' : 'réserve'}</span>
                </div>
                {/* v29 LOT 1 §2 : équiper/déséquiper DEPUIS la Feuille — MÊME action
                    store que l'Équipement (equiperArme + valider multi-mains p.87,
                    FAQ p.453) : refus explicite « Équipement impossible — … ». */}
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (a.equipee) {
                        const ok = equiperArme(a.id, false);
                        setMessageEquip(ok ? `${a.nom} déséquipée` : 'Déséquipement impossible');
                      } else {
                        const v = validerEquipement(character, { ...a, equipee: true });
                        if (!v.ok) { setMessageEquip(`Équipement impossible — ${v.raison ?? 'mains occupées'}`); return; }
                        const ok = equiperArme(a.id, true);
                        setMessageEquip(ok ? `${a.nom} équipée` : 'Équipement impossible');
                      }
                    }}
                    className="min-h-[44px] rounded-lg bg-neon-cyan/15 px-2.5 text-[11px] text-neon-cyan active:bg-neon-cyan/25"
                  >
                    {a.equipee ? 'Déséquiper' : 'Équiper'}
                  </button>
                </div>
              </div>
            ))}
            {(filtreEquip === 'tous' || filtreEquip === 'modules') && character.modules.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5">
                <p className="text-xs text-white">{m.nom} {m.etat === 'actif' && <span className="text-neon-cyan">● actif</span>}</p>
                <span className="text-[10px] text-zinc-500">{m.coutPE ? `${m.coutPE} PE` : 'sans énergie'}</span>
              </div>
            ))}
          </div>
        </Accordion>
      </div>
      {/* v27 §2 (recette S16) : armure actuelle en LECTURE SEULE — le changement
          de méta-armure vit en ⚒ Équipement (S23), plus aucun formulaire ici. */}
      <p className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-400">
        Armure portée : <b className="text-white uppercase">{character.metaArmor.modele}</b> · {character.metaArmor.paTotal} PA · {character.metaArmor.peTotal} PE · CdF {character.metaArmor.cdfTotal} — changer : ⚒ Équipement.
      </p>
      {/* v27 §2 (recette S14) : le bloc « Personnage » est replié EN BAS de page —
          la logique interne (dropdowns, coûts p.108, baisse remboursement) est inchangée. */}
      <div className="space-y-3">
        <Accordion titre="Personnage" accent="cyan">
          <AttributsPage />
        </Accordion>
        <Accordion titre="Identité — tarot, motivations, état" accent="gold">
          <IdentitePage />
        </Accordion>
      </div>
      </>)}
    </main>
  );
}


/** Fenêtre « ★ Valeur du chevalier » (prompt v14 §3) — coût total en PG + palier. */
function ValeurChevalier() {
  const character = useCharacterStore((s) => s.character);
  const v = valeurChevalier(character);
  return (
    <Accordion titre="★ Valeur du chevalier" accent="gold" sousTitre={`palier ${palierPuissance(character.gloire).rang}`}>
      <div className="space-y-1 text-xs text-zinc-300">
        <p>Armes : <b className="text-white">{v.armes} PG</b></p>
        <p>Modules installés : <b className="text-white">{v.modules} PG</b></p>
        <p>Overdrives (grille 10/30/50/70/100) : <b className="text-white">{v.overdrives} PG</b></p>
        <p className="border-t border-zinc-800 pt-1">Total de puissance estimé : <b className="text-neon-gold">{v.total} PG</b></p>
        <p className="text-[11px] text-zinc-600">Améliorations et évolutions : intégrées aux postes ci-dessus quand chiffrées (digest).</p>
      </div>
    </Accordion>
  );
}
