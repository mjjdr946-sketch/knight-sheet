/**
 * v28 E9 — Direction A « CRT 1990 » (validée par NunnuN).
 * Garde de source de l'habillage : les utilitaires CRT existent dans
 * globals.css et sont POSÉS sur l'accueil + le header. Règles : CSS pur
 * (aucune image), overlays pointer-events:none, glow JAMAIS sur le texte
 * courant, texte NEUTRE (pas de teinte verte — règle lisibilité NunnuN).
 */
import { describe, it, expect } from 'vitest';

describe('E9 — Direction A « CRT 1990 »', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const css = require('fs').readFileSync('app/globals.css', 'utf8');

  it('les utilitaires CRT existent et sont CSS pur (aucune image externe)', () => {
    for (const util of ['.scanlines::after', '.vignette-crt::before', '.grille-arcade', '.panneau-borne', '.rivet', '.surface-carte', '.lisere-header::after', '.bouton-primaire']) {
      expect(css).toContain(util);
    }
    expect(css).not.toContain('url('); // aucune image — dégradés et gradients CSS uniquement
  });

  it('les overlays CRT sont pointer-events:none (jamais de clic intercepté)', () => {
    const scanlines = css.slice(css.indexOf('.scanlines::after'), css.indexOf('.vignette-crt::before'));
    const vignette = css.slice(css.indexOf('.vignette-crt::before'), css.indexOf('.grille-arcade'));
    expect(scanlines).toContain('pointer-events: none');
    expect(vignette).toContain('pointer-events: none');
  });

  it('les scanlines restent discrètes (opacité ≤ 6% — lisibilité)', () => {
    const scanlines = css.slice(css.indexOf('.scanlines::after'), css.indexOf('.vignette-crt::before'));
    const opacites = [...scanlines.matchAll(/0\.0?(\d+)\)/g)].map((m) => Number(m[1]));
    expect(Math.max(...opacites)).toBeLessThanOrEqual(6);
  });

  it('l\u2019accueil porte la grille arcade + le panneau borne (4 rivets) + cartes surface-carte', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const accueil = require('fs').readFileSync('app/page.tsx', 'utf8');
    expect(accueil).toContain('grille-arcade');
    expect(accueil).toContain('panneau-borne');
    expect(accueil.match(/rivet/g)?.length).toBeGreaterThanOrEqual(8); // 2 panneaux × 4 coins
    expect(accueil).toContain('surface-carte');
    expect(accueil).toContain('bouton-primaire');
  });

  it('le header porte le liseré dégradé (les 2 variantes — allégé + complet)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const gauge = require('fs').readFileSync('components/header/GaugeBar.tsx', 'utf8');
    expect(gauge.match(/lisere-header/g)?.length).toBe(2);
  });

  it('l\u2019overlay CRT est posé sur <body> (toutes les pages)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const layout = require('fs').readFileSync('app/layout.tsx', 'utf8');
    expect(layout).toContain('className="scanlines vignette-crt"');
  });
});
