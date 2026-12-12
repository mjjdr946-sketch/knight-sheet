'use client';

/**
 * TabBar — barre de navigation BASSE, 5 onglets (kit UI/UX LOT 2) :
 * h-16 (64px) + safe-area, Filet supérieur OR sur l'onglet actif,
 * icônes Lucide exclusivement (zéro émoji / glyphe système).
 * Fix état grisé d'Équipement : /personnage/materiel REDIRIGE vers
 * /personnage/equipement — l'état actif suit les DEUX chemins.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Home, ScrollText, Swords, Dices, Backpack } from 'lucide-react';

// 5 onglets — Chevaliers (accueil) · Feuille · Combat · Dés · Équipement
const ONGLETS = [
  { href: '/', label: 'Chevaliers', Icon: Home },
  { href: '/personnage/feuille', label: 'Feuille', Icon: ScrollText },
  { href: '/personnage/combat', label: 'Combat', Icon: Swords },
  { href: '/personnage/des', label: 'Dés', Icon: Dices },
  { href: '/personnage/equipement', label: 'Équipement', Icon: Backpack },
] as const;

function estActif(ongletHref: string, pathname: string) {
  if (ongletHref === '/') return pathname === '/';
  // les routes de redirect (/materiel) gardent l'onglet Équipement actif
  return pathname.startsWith(ongletHref) || (ongletHref === '/personnage/equipement' && pathname.startsWith('/personnage/materiel'));
}

export default function TabBar() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="mx-auto flex max-w-md">
        {ONGLETS.map((onglet) => {
          const actif = estActif(onglet.href, pathname);
          const { Icon } = onglet;
          return (
            <li key={onglet.href} className="flex-1">
              <Link
                href={onglet.href}
                aria-current={actif ? 'page' : undefined}
                className={`relative flex h-16 flex-col items-center justify-center gap-0.5 text-xs transition-colors ${
                  actif ? 'text-neon-cyan' : 'text-zinc-400'
                }`}
              >
                {/* v29 LOT 2 : Filet supérieur OR sur l'onglet actif (maquette) */}
                {actif && (
                  <motion.span
                    layoutId="tab-indicator"
                    className="absolute inset-x-3 top-0 h-[2px]"
                    style={{ background: '#F5B82E', boxShadow: '0 0 8px rgba(245,184,46,0.6)' }}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <Icon className="h-[22px] w-[22px]" strokeWidth={2} aria-hidden />
                {onglet.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
