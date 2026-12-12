/**
 * v29 LOT 3 (kit UI/UX) — Règles d'effets de l'Arsenal (annexe 2, p.414+).
 * « Touchez un effet = règle » : chaque badge d'arme ouvre une feuille avec
 * la règle citée. Les clés sont des mots-clés DU GLOSSAIRE (annexe 2) — le
 * matching se fait par inclusion insensible à la casse.
 * Zéro calcul ici : pur dictionnaire de microcopie citant les pages.
 */
export interface RegleEffet {
  /** Titre lisible de la règle */
  titre: string;
  /** 1-2 phrases de règle (microcopie FR) */
  texte: string;
  /** Page du livre citée */
  page: string;
}

const REGLES: { motCle: string; regle: RegleEffet }[] = [
  { motCle: 'perce armure', regle: { titre: 'Perce armure X', texte: 'X points de PA de la cible sont ignorés — au-delà, tout est percé. Le débordement passe directement en PS.', page: 'annexe 2, p.414' } },
  { motCle: 'pénétrant', regle: { titre: 'Pénétrant X', texte: 'X points du champ de force (CdF) de la cible sont ignorés — au-delà, le CdF est traversé.', page: 'annexe 2, p.414' } },
  { motCle: 'choc', regle: { titre: 'Choc X', texte: 'La cible recule de X mètres et perd son action si elle est de taille inférieure ou égale.', page: 'annexe 2, p.415' } },
  { motCle: 'parasitage', regle: { titre: 'Parasitage X', texte: 'La cible perd X PE (ou 1 action par tranche de 5 PE indisponibles).', page: 'annexe 2, p.415' } },
  { motCle: 'dispersion', regle: { titre: 'Dispersion', texte: 'Les dégâts se répartissent sur plusieurs cibles proches — 1 cible pleine + X cibles touchées à la moitié.', page: 'annexe 2, p.415' } },
  { motCle: 'ultraviolence', regle: { titre: 'Ultraviolence X', texte: 'Dépend de la VIOLENCE : toute cible de moindre taille dans X mètres subit la moitié des dégâts.', page: 'annexe 2, p.416' } },
  { motCle: 'lourd', regle: { titre: 'Lourd', texte: 'L\u2019arme occupe les DEUX mains : aucun combo avec une seconde arme (p.87).', page: 'annexe 2, p.416' } },
  { motCle: 'deux mains', regle: { titre: 'Deux mains', texte: 'L\u2019arme occupe les deux mains — impossible de porter un bouclier ou une seconde arme (p.87).', page: 'annexe 2, p.416' } },
  { motCle: 'grenade', regle: { titre: 'Grenade', texte: 'Arme de type « distance » à zone d\u2019effet : difficulté fixe, dispersion selon le gabarit (p.104).', page: 'annexe 2, p.416' } },
  { motCle: 'chevrotine', regle: { titre: 'Chevrotine', texte: 'Mode alternatif courte portée : +X dégâts à contact/moyenne, moins de portée (modes d\u2019arme, p.118).', page: 'annexe 2, p.416' } },
  { motCle: 'accurate', regle: { titre: 'Accurate', texte: 'L\u2019arme ignore 1 point de difficulté de distance (aménagement p.104).', page: 'annexe 2, p.417' } },
  { motCle: 'volatil', regle: { titre: 'Volatil', texte: 'L\u2019arme gagne X dés de dégâts si le jet d\u2019attaque est un EXPLOIT (p.417).', page: 'annexe 2, p.417' } },
];

/** Retrouve la règle d'un effet (matching par mot-clé, insensible à la casse). */
export function reglePourEffet(effet: string): RegleEffet | null {
  const bas = effet.toLowerCase();
  const trouvee = REGLES.find((r) => bas.includes(r.motCle));
  return trouvee ? trouvee.regle : null;
}

/** Fallback lisible pour un effet absent du glossaire local. */
export const REGLE_INCONNUE: RegleEffet = {
  titre: 'Effet d\u2019arsenal',
  texte: 'Règle détaillée dans l\u2019annexe 2 du livre (glossaire de l\u2019Arsenal).',
  page: 'annexe 2, p.414+',
};
