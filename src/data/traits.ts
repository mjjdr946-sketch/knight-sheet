/**
 * v27 §4 — données partagées des 15 caractéristiques.
 * Source de vérité pour le tri des selects : les traits sont groupés par
 * aspect (ordre du livre Chair, Bête, Machine, Dame, Masque) puis
 * alphabétiques DANS chaque aspect (recette S9).
 * Commentaires FR, identifiants EN (TraitId / AspectId).
 */
import type { AspectId, TraitId } from '@/types/character';

/** Trait : libellé FR du livre (p.21-22) */
export const LIBELLES_TRAITS: Record<TraitId, string> = {
  deplacement: 'Déplacement',
  force: 'Force',
  endurance: 'Endurance',
  hargne: 'Hargne',
  combat: 'Combat',
  instinct: 'Instinct',
  tir: 'Tir',
  savoir: 'Savoir',
  technique: 'Technique',
  aura: 'Aura',
  parole: 'Parole',
  sangfroid: 'Sang-Froid',
  discretion: 'Discrétion',
  dexterite: 'Dextérité',
  perception: 'Perception',
};

/** Aspect : libellé FR du livre */
export const LIBELLES_ASPECTS: Record<AspectId, string> = {
  chair: 'Chair',
  bete: 'Bête',
  machine: 'Machine',
  dame: 'Dame',
  masque: 'Masque',
};

/** Ordre du livre des 5 aspects (recette S9 : Chair, Bête, Machine, Dame, Masque) */
export const ORDRE_ASPECTS: AspectId[] = ['chair', 'bete', 'machine', 'dame', 'masque'];

/**
 * v27 §4 : traits triés par ASPECT puis alphabétique dans chaque aspect
 * (recette S9 — plus de tri alphabétique global). Retourne la liste plate
 * dans l'ordre d'affichage des selects.
 */
export function traitsTriParAspect(): TraitId[] {
  const parAspect: Record<AspectId, TraitId[]> = {
    chair: ['deplacement', 'force', 'endurance'],
    bete: ['hargne', 'combat', 'instinct'],
    machine: ['tir', 'savoir', 'technique'],
    dame: ['aura', 'parole', 'sangfroid'],
    masque: ['discretion', 'dexterite', 'perception'],
  };
  const trie = (traits: TraitId[]) =>
    [...traits].sort((a, b) => LIBELLES_TRAITS[a].localeCompare(LIBELLES_TRAITS[b], 'fr'));
  return ORDRE_ASPECTS.flatMap((a) => trie(parAspect[a]));
}

/** Groupes (aspect → traits triés) pour les <optgroup> des selects */
export function groupesTriParAspect(): { aspect: AspectId; traits: TraitId[] }[] {
  const liste = traitsTriParAspect();
  // 3 caractéristiques par aspect (p.21-22) — l'ordre plat EST l'ordre groupé
  return ORDRE_ASPECTS.map((aspect, i) => ({ aspect, traits: liste.slice(i * 3, i * 3 + 3) }));
}
