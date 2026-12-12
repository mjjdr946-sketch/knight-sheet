'use client';

/**
 * Écran « Qui joue ? » (prompt v12 §1, v19bis) : liste DYNAMIQUE depuis le
 * serveur — après le reset complet il peut y avoir ZÉRO compte : la création
 * en libre-service est alors le seul chemin (prompt v14 §2). Le sas
 * (SHEET_PASSWORD) a déjà validé l'accès — ici on choisit/crée le compte
 * (cookie re-signé avec accountId, sans re-saisie). Pas de distinction de
 * rôle : les 4 comptes initiaux n'existent plus (remise à plat it. 17).
 */
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useCharacterStore } from '@/store/characterStore';

interface Compte { id: string; nom: string; role: string }

export default function QuiJouePage() {
  const [chargement, setChargement] = useState(false);
  const [nouveauNom, setNouveauNom] = useState('');
  const [creation, setCreation] = useState(false);
  const [comptes, setComptes] = useState<Compte[] | null>(null); // null = chargement
  const [erreur, setErreur] = useState(''); // toast VISIBLE (hotfix : jamais de silence)
  // v29 LOT 5 (kit) : nb de CHEVALIERS par compte — GET existant (aucun endpoint modifié)
  const [nbChevaliers, setNbChevaliers] = useState<Record<string, number>>({});

  useEffect(() => {
    fetch('/api/comptes')
      .then((r) => r.json())
      .then((d: { comptes: Compte[] }) => {
        // v29 LOT 1 §0 : masquer les comptes de test (MJ via console)
        const visibles = d.comptes.filter((c) => !c.nom.includes('(test)'));
        setComptes(visibles);
        // compteur de chevaliers par compte (cartes profil du kit)
        visibles.forEach((c) => {
          fetch(`/api/chevaliers?accountId=${encodeURIComponent(c.id)}`)
            .then((r) => r.json())
            .then((f: { fiches: unknown[] }) => setNbChevaliers((prev) => ({ ...prev, [c.id]: f.fiches?.length ?? 0 })))
            .catch(() => setNbChevaliers((prev) => ({ ...prev, [c.id]: 0 })));
        });
      })
      .catch(() => setComptes([]));
  }, []);

  const choisir = async (nom: string, creer = false) => {
    setChargement(true);
    const r = await fetch('/api/comptes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nom, creer }),
    });
    const data = (await r.json()) as { ok: boolean; message?: string };
    if (data.ok) {
      // ops : NE PAS purger ici. La purge silencieuse au changement de compte rendait
      // INATTEIGNABLE la modale « purger ou revendiquer » du wizard (it. 20-bis §2) :
      // quand l'assistant s'ouvrait, le brouillon était déjà null. Le brouillon d'un
      // autre compte est désormais arbitré à l'ouverture de l'assistant.
      const etat = useCharacterStore.getState();
      if (etat.wizardDraft) {
        console.info('[wizard] brouillon conservé au changement de compte (propriétaire:', etat.wizardDraftCompte, ') → arbitrage dans l’assistant');
      }
      localStorage.setItem('knight-compte', nom); // préférence UI uniquement (cookie knight-compte posé par l'API)
      window.location.href = '/';
    } else {
      // HOTFIX : erreur VISIBLE dans la page (bandeau rouge), plus jamais un silence
      setErreur(data.message ?? 'Erreur de sélection de compte');
      setChargement(false);
    }
  };

  return (
    <main className="mx-auto flex h-dvh max-w-md lg:max-w-2xl flex-col items-center justify-center gap-4 px-3">
      <h1 className="font-display text-2xl text-neon-cyan">Qui joue ?</h1>
      {erreur && (
        <p className="w-full rounded-lg border border-red-800 bg-red-900/40 px-3 py-2 text-center text-xs font-semibold text-red-200" role="alert">
          ⚠ {erreur}
        </p>
      )}

      <div className="w-full space-y-2.5">
        {comptes === null ? (
          <p className="animate-pulse text-center text-sm text-zinc-500">Chargement…</p>
        ) : comptes.filter((c) => !c.nom.includes('(test)')).length === 0 ? (
          // v29 LOT 1 §0 : le message d'état vide compte les comptes VISIBLES
          <p className="text-center text-sm text-zinc-400">
            Aucun compte encore — crée le tien pour commencer.
          </p>
        ) : (
          // v29 LOT 1 §0 : les comptes marqués « (test) » (scripts/mark-test-accounts.mjs)
          // sont masqués aux joueurs — le MJ y accède via sa console, pas via l'écran public.
          // v29 LOT 5 (kit) : CARTES PROFIL — monogramme, nb chevaliers (accord
          // singulier/pluriel), chevron Lucide
          comptes.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={chargement}
              onClick={() => choisir(c.nom)}
              className="panneau flex min-h-[64px] w-full items-center gap-3 px-3 text-left active:bg-zinc-800"
            >
              {/* monogramme — carré chanfreiné, initiale du compte */}
              <span className="chanfrein flex h-10 w-10 shrink-0 items-center justify-center bg-[#F5B82E] text-base font-bold text-black" aria-hidden>
                {c.nom.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-bold text-white">{c.nom}</span>
                <span className="block text-[11px] text-zinc-400">
                  {nbChevaliers[c.id] ?? 0} chevalier{(nbChevaliers[c.id] ?? 0) > 1 ? 's' : ''}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-zinc-500" aria-hidden />
            </button>
          ))
        )}
      </div>

      <div className="w-full space-y-2">
        {!creation ? (
          <button type="button" onClick={() => setCreation(true)} className="min-h-[48px] w-full rounded-lg border border-neon-cyan/40 bg-neon-cyan/10 text-sm font-bold text-neon-cyan active:bg-neon-cyan/20">
            + Créer un nouveau compte
          </button>
        ) : (
          <div className="flex gap-2">
            <input value={nouveauNom} onChange={(e) => setNouveauNom(e.target.value)} placeholder="Nom du compte…"
              className="min-h-[48px] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white" />
            <button type="button" onClick={() => nouveauNom.trim() && choisir(nouveauNom.trim(), true)}
              className="min-h-[48px] rounded-lg bg-neon-cyan/20 px-3 text-sm font-bold text-neon-cyan">Créer</button>
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-zinc-600">
        Chaque compte garde ses propres chevaliers et adversaires (sauvegarde serveur).
      </p>
    </main>
  );
}
