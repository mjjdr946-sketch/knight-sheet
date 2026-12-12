'use client';

/**
 * Page de login (prompt v6 §5) — mot de passe unique partagé.
 * Message d'erreur volontairement générique.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [erreur, setErreur] = useState(false);
  const [attente, setAttente] = useState(false);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttente(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        // CORRECTIF ops (it. 11) : sans compte choisi, le layout ne charge rien du
        // serveur (compteActif() = null) et l'app reste sur le cache local →
        // la recette de persistance ne peut pas démarrer. On passe par « Qui joue ? »
        // au premier login, puis direct à l'accueil.
        const dejaCompte = typeof window !== 'undefined' ? window.localStorage.getItem('knight-compte') : null;
        router.push(dejaCompte ? '/' : '/quijoue');
        router.refresh();
      } else {
        setErreur(true);
      }
    } catch {
      setErreur(true);
    } finally {
      setAttente(false);
    }
  };

  return (
    <div className="micro-grille flex h-dvh items-center justify-center bg-zinc-950 px-6">
      {/* v29 LOT 5 (kit) : sas d'entrée — repères visière + CTA ENTRER Or plein */}
      <form onSubmit={soumettre} className="hud-brackets w-full max-w-sm space-y-4 border border-zinc-800 bg-zinc-900/80 p-6">
        <h1 className="font-display text-center text-xl text-neon-cyan">Knight</h1>
        <p className="text-center text-sm text-zinc-500">Feuille de personnage — accès protégé</p>
        <label className="block">
          <span className="text-xs uppercase text-zinc-500">Mot de passe</span>
          <input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setErreur(false); }}
            autoComplete="current-password"
            className="mt-1 min-h-[48px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white outline-none focus:border-neon-cyan"
            autoFocus
          />
        </label>
        {erreur && <p className="text-center text-sm text-red-400">Accès refusé</p>}
        <button
          type="submit"
          disabled={attente || password.length === 0}
          className="bouton-primaire chanfrein min-h-[48px] w-full text-base font-bold uppercase tracking-widest disabled:opacity-40 active:brightness-90"
        >
          Entrer
        </button>
      </form>
    </div>
  );
}
