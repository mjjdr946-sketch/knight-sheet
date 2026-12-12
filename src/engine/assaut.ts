/**
 * Moteur du MODE ASSAUT (règles maison NunnuN — gestion de masse, brief §4).
 * Tout est PUR : aucun set, aucun réseau — la page applique via les actions
 * du store existantes (applyDamage, depenserPEUsage).
 *
 * Décisions MJ tranchées (déc. 2026) :
 * — action mineure en plus de l'action majeure de la minute : NON ;
 * — +1 coche : conditions EN OU — dégâts moyens ≥ SEUIL_DEUX_COCHES (25)
 *   OU 3+ excédentaires ;
 * — contrepartie de horde : CHOIX DU JOUEUR — taxe aux PA (CdF absorbe le
 *   reste) OU 2 PE pour esquiver.
 */
import type { Weapon } from '../types/character';
import { moyenneDegats } from './damage';
import type { Character } from '../types/character';

/** Assaut de 4-6 minutes (1 tour = 1 minute) — l'app fixe 5 minutes par défaut. */
export const MINUTES_ASSAUT = 5;
/** Seuil de dégâts moyens pour +1 coche (décision MJ : ≥ 25). */
export const SEUIL_DEUX_COCHES = 25;
/** Excédentaires minimum pour +1 coche (décision MJ : 3+). */
export const EXCEDENT_LOURD = 3;
/** Esquive de la taxe de horde : 2 PE. */
export const PE_ESQUIVE = 2;
/** Zoom avant boss : danger environnemental passif = −5 PA par minute. */
export const TAXE_BOSS_PA = 5;
/** Difficulté de masse : les ennemis sont touchés au-delà de 2 réussites. */
export const DIFFICULTE_MASSE = 2;
/** Maximum de coches par type d'ennemi (coches, pas de PS/PA/CdF hostiles). */
export const COCHES_PAR_TYPE = { sbire: 1, moyen: 2, lourd: 3 } as const;
export type TypeEnnemi = keyof typeof COCHES_PAR_TYPE;

export interface OptionsFrappe {
  /** L'ennemi visé est un LOURD : ses bonus de masse ne s'appliquent qu'avec perce-armure */
  cibleLourde: boolean;
  /** L'arme perce l'armure (effet du glossaire) — ignore l'immunité des lourds */
  perceArmure: boolean;
  /** Effet « Lourd / Deux mains » de l'arme (kit : +1 coche) */
  effetLourd: boolean;
  /** Effets de ZONE — dispersion/ultraviolence : sbire voisin auto */
  dispersionOuUltraviolence: boolean;
  /** Effets CHOC / PARASITAGE : la cible ne riposte pas (taxe de horde levée) */
  chocOuParasitage: boolean;
}

/** Les effets « gérés » du Mode Assaut (kit : effets simplifiés) — détection par glossaire. */
export function detecterEffetsAssaut(arme: Weapon): OptionsFrappe {
  const bas = arme.effets.map((e) => e.toLowerCase());
  return {
    cibleLourde: false,
    perceArmure: bas.some((e) => e.includes('perce armure')),
    effetLourd: bas.some((e) => e.includes('lourd') || e.includes('deux mains')),
    dispersionOuUltraviolence: bas.some((e) => e.includes('dispersion') || e.includes('ultraviolence')),
    chocOuParasitage: bas.some((e) => e.includes('choc') || e.includes('parasitage')),
  };
}

/**
 * Touches → COCHES (gestion de masse) :
 * — une touche standard = 1 coche ;
 * — +1 coche si dégâts moyens ≥ 25 OU 3+ excédentaires (décision MJ, en OU)
 *   OU effet lourd de l'arme ;
 * — l'immunité des LOURDS : les conditions de bonus ne s'appliquent pas à
 *   eux SAUF avec perce-armure (kit).
 */
export function touchesVersCoches(
  degatsMoyens: number,
  excedentaires: number,
  arme: Weapon,
  character: Character,
  options: { cibleLourde?: boolean } = {},
): { coches: number; raison: string[] } {
  const opts = { ...detecterEffetsAssaut(arme), cibleLourde: options.cibleLourde ?? false };
  const moyenne = degatsMoyens; // la moyenne VIENT DU MOTEUR (moyenneDegats) — param unique
  const raisons: string[] = ['touche standard = 1 coche'];
  let coches = 1;
  const immuni = opts.cibleLourde && !opts.perceArmure;
  const plusUn =
    (!immuni && (moyenne >= SEUIL_DEUX_COCHES || excedentaires >= EXCEDENT_LOURD || opts.effetLourd));
  if (plusUn) {
    coches += 1;
    if (moyenne >= SEUIL_DEUX_COCHES) raisons.push(`dégâts moyens ${moyenne} ≥ ${SEUIL_DEUX_COCHES} (décision MJ)`);
    else if (excedentaires >= EXCEDENT_LOURD) raisons.push(`${excedentaires} excédentaires ≥ 3`);
    else raisons.push('effet lourd de l\u2019arme');
  } else if (immuni) {
    raisons.push('immunité du LOURD — conditions ignorées (perce-armure requis)');
  }
  return { coches, raison: raisons };
}

/** Choix du joueur en fin de minute (décision MJ) : taxe aux PA ou 2 PE d'esquive. */
export interface ChoixHorde {
  choix: 'taxe' | 'esquive';
  /** Dégâts fixes de la taxe (kit) — CdF absorbe le reste via le moteur */
  degatsFixes: number;
}

/** La riposte peut être LAVÉE par CHOC/PARASITAGE (« pas de riposte »). */
export function taxeLeveeParEffet(opts: OptionsFrappe): boolean {
  return opts.chocOuParasitage;
}

/** Dégâts fixes de la horde pour la minute — sbires restants de la zone. */
export function degatsHorde(ciblesRestantes: number): number {
  return Math.max(0, ciblesRestantes); // 1 dégât fixe par cible encore debout (maison)
}
