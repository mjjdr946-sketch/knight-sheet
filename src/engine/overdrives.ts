/**
 * Moteur — achat d'Overdrives (v28 E7).
 * Source unique des coûts et paliers — digest annexe Arsenal :
 *   • coûts : niv 1 = 10, niv 2 = 30, niv 3 = 50, niv 4 = 70, niv 5 = 100 PG
 *     (digest l.855 — « coûts identiques… les niveaux précédents sont requis »)
 *   • accès rare : au-delà du niveau 2, 300 PG cumulés requis (digest l.595/l.855)
 *   • la monnaie est la GLOIRE (v28 E8 : PG = équipement, XP = progression p.108)
 */
import type { TraitId } from '../types/character';

/** Coût PG d'un niveau d'Overdrive (niv 1..5) */
export const COUTS_OD: Record<number, number> = { 1: 10, 2: 30, 3: 50, 4: 70, 5: 100 };

/** Palier de puissance (PG cumulés) requis pour ce niveau — rare au-delà de 2 */
export function palierOdRequis(niveau: number): number {
  return niveau >= 3 ? 300 : 0;
}

/** Niveau OD actuel d'un trait — TOUTES origines confondues (base, achat, type-warrior) */
export function niveauOdActuel(overdrives: { trait: TraitId; niveau: number }[], trait: TraitId): number {
  return overdrives.filter((o) => o.trait === trait).reduce((max, o) => Math.max(max, o.niveau), 0);
}

/** Refus d'achat OD — null si permis, sinon la raison affichée (bouton gris) */
export function raisonRefusOverdrive(
  gloire: number,
  overdrives: { trait: TraitId; niveau: number }[],
  trait: TraitId,
): string | null {
  const actuel = niveauOdActuel(overdrives, trait);
  const cible = actuel + 1;
  if (cible > 5) return 'Niveau max : 5 (digest annexe Arsenal)';
  const cout = COUTS_OD[cible]!;
  if (palierOdRequis(cible) > gloire) {
    return `Palier rare : 300 PG cumulés requis (digest l.595)`;
  }
  if (cout > gloire) return `Il te manque ${cout - gloire} PG (niv ${cible} = ${cout} PG)`;
  return null;
}
