'use client';

/**
 * Onglet Dés (prompt v8 livrable 3) — jets de combo génériques.
 * 2 traits + OD inclus ; difficulté libre ; exploit/échec critique détectés.
 * Toucher = réussites strictement > difficulté (mécanique p.76-78).
 */
import { useState, useCallback, useEffect } from 'react';
import { useShake, activerGyroscope } from '../use-shake';
import { lancerDes, compterReussites, estExploit, estEchecCritique } from '@/engine/dice';
import { useCharacterStore } from '@/store/characterStore';
import ResultatAnime, { useCinematique } from '../../../components/ui/ResultatAnime';
import { LIBELLES_TRAITS, LIBELLES_ASPECTS, groupesTriParAspect, traitsTriParAspect } from '@/data/traits';
import type { TraitId } from '@/types/character';
import { Vibrate } from 'lucide-react';
import Toast from '../../../components/ui/Toast';

interface JetResultat {
  des: number[];
  reussites: number;
  auto: number;
  total: number;
  exploit: boolean;
  echecCritique: boolean;
}

export default function DesPage() {
  const character = useCharacterStore((s) => s.character);
  const basculerFavori = useCharacterStore((s) => s.basculerFavori);
  // v29 fix devops : `favoris` est un string[] (pas un Record) — l'ancien cast
  // en Record rendait Object.keys(['a','b']) = ['0','1'] → favorisCombos vide
  // et estFavori toujours faux.
  const favoris: string[] = (character.favoris ?? []) as string[];

  const [base, setBase] = useState<TraitId>('combat');
  const [combo, setCombo] = useState<TraitId>('force');

  // ─── v27 §4 (recette S9/S10) : selects triés par ASPECT puis alphabétique ──
  // Recette S9 : ordre Chair, Bête, Machine, Dame, Masque (p.21-22), traits
  // alphabétiques DANS chaque aspect — plus de tri alphabétique global.
  // Recette S10 : le trait de BASE est grisé dans la colonne Combo (un combo =
  // 2 traits DISTINCTS, p.76-78). Si le base devient le combo courant, on
  // bascule le combo sur le premier trait disponible.
  const changerBase = (t: TraitId) => {
    setBase(t);
    if (t === combo) {
      const autre = traitsTriParAspect().find((x) => x !== t);
      if (autre) setCombo(autre);
    }
  };

  /** Select de traits (shared) : groupes par aspect, base grisé si demandé */
  const selectTraits = (valeur: TraitId, opts: { estBase?: boolean; griserBase?: TraitId; ariaLabel?: string }) => (
    <select
      value={valeur}
      onChange={(e) => opts.estBase ? changerBase(e.target.value as TraitId) : setCombo(e.target.value as TraitId)}
      aria-label={opts.ariaLabel}
      className="min-h-[48px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white"
    >
      {groupesTriParAspect().map((g) => (
        <optgroup key={g.aspect} label={LIBELLES_ASPECTS[g.aspect]}>
          {g.traits.map((t) => (
            <option key={t} value={t} disabled={opts.griserBase === t}>
              {LIBELLES_TRAITS[t]} ({character.traits[t]}){opts.griserBase === t ? ' — base' : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
  const [difficulte, setDifficulte] = useState(2);
  // v29 LOT 4 (kit) : TAP CARAC sur la Feuille → lanceur PRÉ-REMPLI
  // (/personnage/des?base=X — lecture locale de l'URL, zéro endpoint)
  useEffect(() => {
    const baseUrl = new URLSearchParams(window.location.search).get('base') as TraitId | null;
    if (baseUrl && character.traits[baseUrl] !== undefined) changerBase(baseUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // v29 LOT 3 (kit) : FAVORIS EN TÊTE — les combos favorisés (★) se rechargent
  // d'un tap ; toast discret (jamais alert()).
  const [toast, setToast] = useState('');
  // v29 fix devops : favoris en string[] — les combos vivent sous « combo:base+combo » ;
  // le combo du favori est le 2e terme du split ('+') — l'ancien Object.keys rendait
  // « 0 », « 1 »… et le bloc « Favoris en tête » ne s'affichait jamais.
  const favorisCombos = favoris
    .filter((k) => k.startsWith('combo:'))
    .map((k) => {
      const [b, c] = k.slice(6).split('+');
      return { id: k, base: b, combo: c } as { id: string; base: TraitId; combo: TraitId };
    });
  const [resultat, setResultat] = useState<JetResultat | null>(null);
  const [cinematique] = useCinematique();
  const [historique, setHistorique] = useState<string[]>([]);
  // Prompt v10 §2 : OD à ACTIVER pour ce jet (défaut = toutes les OD des 2 traits)
  const [odsDesactives, setOdsDesactives] = useState<Set<string>>(new Set());

  const comboId = `combo:${base}+${combo}`;
  // v29 fix devops : favoris string[] → estFavori via includes (l'ancien
  // favoris[comboId] sur un tableau ne trouvait jamais rien)
  const estFavori = favoris.includes(comboId);

  const lancer = () => {
    const nBase = character.traits[base];
    const nCombo = character.traits[combo];
    const odNiveau = character.overdrives
      .filter((o) => (o.trait === base || o.trait === combo) && !odsDesactives.has(o.trait))
      .reduce((a, o) => a + o.niveau, 0);
    const totalDes = nBase + nCombo; // p.76 : dés = base + combo
    const des = lancerDes(totalDes);
    const reussites = compterReussites(des);
    const auto = odNiveau; // OD : réussites automatiques (p.130)
    const total = reussites + auto;
    const r: JetResultat = {
      des,
      reussites,
      auto,
      total,
      exploit: estExploit(des),
      echecCritique: estEchecCritique(des),
    };
    setResultat(r);
    setHistorique((h) => [`base ${base} ${nBase} + combo ${combo} ${nCombo} + OD ${auto} → ${total} vs ${difficulteFixe()} ${total > difficulte ? '✓ SUCCÈS' : '✗ ÉCHEC'}`, ...h].slice(0, 10));
  };

  const difficulteFixe = () => difficulte;

  // Secouer le téléphone = lancer les dés (prompt v8 livrable 7)
  const [secousseOk, setSecousseOk] = useState(false);
  const lancerStable = useCallback(lancer, [base, combo, character.traits, character.overdrives, difficulte]);
  useShake(lancerStable, secousseOk);

  return (
    <main className="mx-auto max-w-md lg:max-w-2xl space-y-4 px-3 pb-24 pt-4">
      <h1 className="font-display text-xl text-neon-cyan">Jets de dés</h1>

      {/* v29 LOT 3 (kit) : FAVORIS EN TÊTE — 1 tap recharge le combo */}
      {favorisCombos.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {favorisCombos.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => { changerBase(f.base as TraitId); setCombo(f.combo as TraitId); setToast(`Favori chargé : ${f.base} + ${f.combo}`); }}
              className="min-h-[44px] rounded-full border border-neon-gold/40 px-2.5 text-[11px] text-neon-gold"
            >
              ★ {LIBELLES_TRAITS[f.base as TraitId]} + {LIBELLES_TRAITS[f.combo as TraitId]}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs uppercase tracking-widest text-zinc-500">Base</label>
          {selectTraits(base, { estBase: true, ariaLabel: 'Trait de base' })}
        </div>
        <div>
          <label className="mb-1 block text-xs uppercase tracking-widest text-zinc-500">Combo</label>
          {selectTraits(combo, { griserBase: base, ariaLabel: 'Trait de combo' })}
        </div>
      </div>

      {/* v29 LOT 3 (kit) : STEPPER difficulté − / valeur / + */}
      <div className="flex items-center justify-between">
        <label className="text-xs uppercase tracking-widest text-zinc-500">Difficulté (réussites à dépasser)</label>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Retirer 1 à la difficulté" onClick={() => setDifficulte((d) => Math.max(0, d - 1))} className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">−</button>
          <span className="chiffres w-10 text-center text-xl font-bold text-white">{difficulte}</span>
          <button type="button" aria-label="Ajouter 1 à la difficulté" onClick={() => setDifficulte((d) => Math.min(12, d + 1))} className="h-12 w-12 rounded-lg border border-zinc-700 text-xl text-zinc-300 active:bg-zinc-800">+</button>
        </div>
      </div>

      {(character.overdrives.filter((o) => o.trait === base || o.trait === combo).length > 0) && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-2">
          <p className="mb-1 text-[11px] uppercase tracking-widest text-zinc-600">Overdrives actives sur ce jet (p.130)</p>
          {/* v29 LOT 3 (kit) : PUCES OD — diode carrée, clic = bascule, OD 0 estompée */}
          <div className="flex flex-wrap gap-2">
            {['OD ' + base, 'OD ' + combo].filter((v, i, arr) => arr.indexOf(v) === i).map((label) => {
              const trait = label.slice(3) as typeof base;
              const niveauOD = character.overdrives.filter((o) => o.trait === trait).reduce((a, o) => a + o.niveau, 0);
              const desactive = odsDesactives.has(trait);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setOdsDesactives((s) => {
                    const next = new Set(s);
                    if (desactive) next.delete(trait); else next.add(trait);
                    return next;
                  })}
                  className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] ${
                    desactive || niveauOD === 0 ? 'border-zinc-800 text-zinc-600' : 'border-neon-cyan/60 bg-neon-cyan/10 text-neon-cyan'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 ${desactive || niveauOD === 0 ? 'bg-zinc-700' : 'bg-neon-cyan'}`} />
                  {label} <b className="chiffres">+{desactive ? 0 : niveauOD} réussites</b>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* v29 LOT 3 (kit) : CTA chanfreinée (Or Camelot plein) */}
      <button type="button" onClick={lancer} className="bouton-primaire chanfrein min-h-[56px] w-full text-base font-bold uppercase tracking-widest active:brightness-90">
        LANCER {character.traits[base] + character.traits[combo]} dés
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={() => basculerFavori(comboId)} className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 text-xs text-zinc-400 active:bg-zinc-800">
          {estFavori ? '★ Favori' : '☆ Ajouter aux favoris'}
        </button>
        <button
          type="button"
          onClick={async () => { const ok = await activerGyroscope(); setSecousseOk(ok); setToast(ok ? 'Secousse activée — secouez pour lancer' : 'Gyroscope indisponible sur cet appareil'); }}
          className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 text-xs text-zinc-400 active:bg-zinc-800"
        >
          <Vibrate className="h-4 w-4" strokeWidth={2} aria-hidden /> {secousseOk ? 'Secousse activée' : 'Secouer pour lancer'}
        </button>
      </div>

      {resultat && (
        <ResultatAnime
          total={`${resultat.total} ${resultat.total > difficulte ? '✓' : '✗'}`}
          verdict={resultat.echecCritique ? 'critique' : resultat.total > difficulte ? 'succes' : 'echec'}
          cinematique={cinematique}
        >
          <p className="text-2xl font-bold text-white">
            {resultat.total} {resultat.total > difficulte ? '✓' : '✗'}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {resultat.reussites} paires + {resultat.auto} OD
          </p>
          <details className="mt-2 rounded-lg border border-zinc-800 px-2 py-1">
            <summary className="cursor-pointer text-[11px] uppercase tracking-widest text-zinc-500">
              Détail du jet
            </summary>
            <ul className="mt-1 space-y-0.5 text-[11px] text-zinc-400">
              {resultat.des.map((d: number, i: number) => (
                <li key={i} className={d % 2 === 0 ? 'text-neon-cyan' : 'text-zinc-500'}>
                  dé {i + 1} : {d} {d % 2 === 0 ? '(paire)' : '(impair)'}
                </li>
              ))}
            </ul>
          </details>
          {resultat.exploit && <p className="mt-1 text-sm font-bold text-neon-gold">EXPLOIT — relance (p.77)</p>}
          {resultat.echecCritique && <p className="mt-1 text-sm font-bold text-red-400">ÉCHEC CRITIQUE (p.77)</p>}
        </ResultatAnime>
      )}

      {/* TOAST discret auto-dismiss (fix devops — jamais alert()) */}
      <Toast message={toast} onClear={() => setToast('')} />

      {historique.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-2">
          <p className="mb-1 text-[11px] uppercase tracking-widest text-zinc-600">Historique</p>
          {historique.map((h, i) => <p key={i} className="text-[11px] text-zinc-500">{h}</p>)}
        </div>
      )}
    </main>
  );
}
