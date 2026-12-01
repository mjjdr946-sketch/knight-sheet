/**
 * API chevaliers (prompt v12 §2) — CRUD par compte.
 * GET  ?accountId=…  → liste des fiches du compte
 * PUT  { accountId, fiche } → sauvegarde (garde scellement CÔTÉ API, §0.2 :
 *      une fiche scellée ne peut être modifiée que sur les jauges de jeu)
 * DELETE ?accountId=…&id=…
 */
import { NextRequest, NextResponse } from 'next/server';
import { chevaliersDuCompte, sauverChevalier, supprimerChevalier } from '@/lib/db';
import type { Character } from '@/types/character';

export async function GET(req: NextRequest) {
  const accountId = req.nextUrl.searchParams.get('accountId');
  if (!accountId) return NextResponse.json({ ok: false, message: 'accountId requis' }, { status: 400 });
  const fiches = chevaliersDuCompte(accountId).map((r) => JSON.parse(r.fiche) as Character);
  return NextResponse.json({ ok: true, fiches });
}

/** IT. 21 §1 : la garde passe en liste INVERSE — tout champ qui n'est pas
 * STRUCTUREL (identité de création) est modifiable sur fiche scellée : jauges,
 * combat, favoris, XP/évolutions, modules (activer/désactiver), armes
 * (équiper/modes), armure déployée (Shrine/Watchtower/Guardian), déverrouillage
 * (scelle), conditions/styles de jeu, ascribes d'agonie. Une liste POSITIVE
 * oubliait systématiquement le champ suivant (3 rounds de bandeau « non
 * sauvegardé » à tort). */
const CHAMPS_STRUCTURELS = new Set(['id', 'nom', 'classe', 'concept', 'archetypeId', 'sectionId', 'metaArmor']);

/**
 * v28 bug 1 (QA, 3e signalement — Shrine/Watchtower « connexion perdue ») :
 * les capacités d'armure vivent DANS metaArmor — leur toggle est une ACTION
 * DE JEU (coût PE, FAQ p.455). Le diff brut de metaArmor rejetait donc tout
 * toggle en 403 → bandeau « non sauvegardé / connexion perdue » à chaque
 * activation de mode sous Paladin. La garde structurelle compare désormais
 * metaArmor SANS le sous-champ `capacites` : changer de modèle reste bloqué
 * (structurel), activer/désactiver un mode passe (jeu).
 */
function metaArmorStructurelle(ma: unknown): string {
  if (!ma || typeof ma !== 'object') return '';
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { capacites: _jeu, ...structurel } = ma as Record<string, unknown>;
  return JSON.stringify(structurel);
}

export async function PUT(req: NextRequest) {
  const { accountId, fiche } = (await req.json()) as { accountId: string; fiche: Character };
  if (!accountId || !fiche?.id) return NextResponse.json({ ok: false, message: 'payload incomplet' }, { status: 400 });

  // garde scellement côté API (§0.2) : comparer à la version serveur
  const existante = chevaliersDuCompte(accountId).find((r) => r.id === fiche.id);
  if (existante) {
    const ancienne = JSON.parse(existante.fiche) as Character;
    if (ancienne.scelle) {
      // ne diff que sur les champs de jeu (metaArmor : sans le sous-champ capacites)
      const diffChamp = (k: string): boolean => {
        const apres = (fiche as unknown as Record<string, unknown>)[k];
        const avant = (ancienne as unknown as Record<string, unknown>)[k];
        if (k === 'metaArmor') return metaArmorStructurelle(apres) !== metaArmorStructurelle(avant);
        return JSON.stringify(apres) !== JSON.stringify(avant);
      };
      const horsJeu = Object.keys(fiche).filter((k) => CHAMPS_STRUCTURELS.has(k) && diffChamp(k));
      if (horsJeu.length > 0) {
        return NextResponse.json({ ok: false, message: `Fiche scellée — identité bloquée : ${horsJeu.join(', ')}` }, { status: 403 });
      }
    }
  }
  sauverChevalier(accountId, fiche);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const accountId = req.nextUrl.searchParams.get('accountId');
  const id = req.nextUrl.searchParams.get('id');
  if (!accountId || !id) return NextResponse.json({ ok: false, message: 'paramètres manquants' }, { status: 400 });
  // La route ne doit pas mentir : 0 ligne supprimée = 404 (un id erroné renvoyait
  // {ok:true} et la fiche revenait au rechargement suivant).
  const n = supprimerChevalier(accountId, id);
  if (n === 0) return NextResponse.json({ ok: false, message: 'fiche introuvable' }, { status: 404 });
  return NextResponse.json({ ok: true, supprimees: n });
}
