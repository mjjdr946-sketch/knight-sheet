/**
 * Données du MODE ASSAUT (règles maison NunnuN) — zones interconnectées et
 * incidents majeurs (dilemmes) : 1 minute = 1 incident. Pur dictionnaire,
 * aucun calcul (kit : « l'app fournit l'équivalent numérique du tableau
 * Velleda »).
 */

/** Équivalences de portée (kit §4) : distance en zones → portée du livre. */
export const PORTE_PAR_DISTANCE = {
  0: 'contact',
  1: 'moyenne',
  2: 'longue',
  3: 'lointaine',
} as const;

/** v29 fix devops : distance de zone par PARCOURS DU GRAPHE (BFS sur les
 * connexions) — l'ancienne différence d'index (|iA - iB|) donnait des portées
 * fausses (ex. Écuries 0 → Donjon 4 = « lointaine » alors qu'elles ne sont pas
 * connectées à cette distance). */
export function distanceZones(idA: string, idB: string): number {
  if (idA === idB) return 0;
  const vue = new Set<string>([idA]);
  const file: { id: string; d: number }[] = [{ id: idA, d: 0 }];
  while (file.length > 0) {
    const courant = file.shift()!;
    const zone = ZONES_ASSAUT.find((z) => z.id === courant.id);
    for (const voisin of zone?.connexions ?? []) {
      if (voisin === idB) return courant.d + 1;
      if (!vue.has(voisin)) { vue.add(voisin); file.push({ id: voisin, d: courant.d + 1 }); }
    }
  }
  return 3; // hors graphe = lointaine (plafond de l'échelle)
}

export function libellePorte(idA: string, idB: string): string {
  const cle = Math.min(3, distanceZones(idA, idB)) as keyof typeof PORTE_PAR_DISTANCE;
  return PORTE_PAR_DISTANCE[cle];
}

/** 5 zones interconnectées (assaut type) — liseré index = distance. */
export interface Zone {
  id: string;
  nom: string;
  /** Zones reliées (adjacentes = portée moyenne) */
  connexions: string[];
}

export const ZONES_ASSAUT: Zone[] = [
  { id: 'barbican', nom: 'Barbican', connexions: ['cour'] },
  { id: 'cour', nom: 'Cour basse', connexions: ['barbican', 'chapelle', 'ecuries'] },
  { id: 'chapelle', nom: 'Chapelle', connexions: ['cour', 'donjon'] },
  { id: 'ecuries', nom: 'Écuries', connexions: ['cour'] },
  { id: 'donjon', nom: 'Donjon', connexions: ['chapelle'] },
];

/** Incidents majeurs — 1 par minute (horloge du kit). Dilemmes maison. */
export interface Incident {
  titre: string;
  /** Le dilemme à arbitrer avec le MJ */
  dilemme: string;
}

export const INCIDENTS_ASSAUT: Incident[] = [
  { titre: 'Brasier dans les écuries', dilemme: 'Sauver les destriers ou verrouiller la porte pour ralentir la horde ?' },
  { titre: 'Le chef s\u2019esquive vers le donjon', dilemme: 'Chasing la cible principale OU contenir les renforts qui débouchent ?' },
  { titre: 'Un allié tombe à l\u2019agonie', dilemme: 'Le relever (1 minute de retard) ou le laisser à la garde du MJ ?' },
  { titre: 'La chapelle scellée s\u2019ouvre', dilemme: 'Piller la relique (héritage) ou renforcer le verrou (zone sûre) ?' },
  { titre: 'La horde franchit le mur', dilemme: 'Renforcer une autre zone OU concentrer le feu sur le chef (minuteur du boss) ?' },
];
