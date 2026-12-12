/**
 * v29 LOT 2 — DA « Visière de Méta-Armure » (kit UI/UX).
 * CETTE GARDE REMPLACE celle de la Direction A CRT (v28 E9) — l'habillage
 * CRT est PURGÉ (kit : « éliminer rivets isolés », fond uniforme). Garde :
 * tokens Visière posés, 3 polices branchées, Lucide dans la nav, CTA Or
 * Camelot plein, zéro émoji système dans les composants shell.
 */
import { describe, it, expect } from 'vitest';

describe('LOT 2 — fondations « Visière »', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const css = require('fs').readFileSync('app/globals.css', 'utf8');

  it('tokens Visière : fond #07090D, panneaux #10151E, contrôles #161D29, Or Camelot', () => {
    expect(css).toContain('--bg-main: 222 26% 4%');        // #07090D
    expect(css).toContain('--bg-elevated: 217 22% 9%');    // #10151E
    expect(css).toContain('--bg-control: 217 22% 12%');    // #161D29
    expect(css).toContain('--gold-camelot: 42 90% 57%');   // #F5B82E
  });

  it('l\u2019habillage CRT v28 est PURGÉ (kit : éliminer rivets isolés)', () => {
    expect(css).not.toContain('.scanlines');
    expect(css).not.toContain('.vignette-crt');
    expect(css).not.toContain('.panneau-borne');
    expect(css).not.toContain('.rivet');
  });

  it('micro-grille 3,5 % + chanfrein + hud-brackets (repères visière du LOT 3)', () => {
    expect(css).toContain('.micro-grille');
    expect(css).toContain('/ 0.035'); // 3,5 %
    expect(css).toContain('.chanfrein');
    expect(css).toContain('.hud-brackets');
    expect(css).toContain('clip-path');
  });

  it('CTA primaire : Or Camelot PLEIN, texte noir (WCAG AA ≥ 4,5:1)', () => {
    const cta = css.slice(css.indexOf('.bouton-primaire'), css.indexOf('/* Chiffres'));
    expect(cta).toContain('#F5B82E');
    expect(cta).toContain('color: #0A0A0A');
  });

  it('3 polices branchées (Chakra Petch / Inter / JetBrains Mono) via next/font', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const layout = require('fs').readFileSync('app/layout.tsx', 'utf8');
    expect(layout).toContain("Chakra_Petch({ subsets: ['latin']");
    expect(layout).toContain("Inter({ subsets: ['latin']");
    expect(layout).toContain("JetBrains_Mono({ subsets: ['latin']");
    expect(layout).toContain("--font-display");
    expect(layout).toContain("--font-body");
    expect(layout).toContain("--font-mono-chiffres");
  });

  it('zéro émoji système dans le shell (TabBar + GaugeBar = Lucide)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const tab = require('fs').readFileSync('components/navigation/TabBar.tsx', 'utf8');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const gauge = require('fs').readFileSync('components/header/GaugeBar.tsx', 'utf8');
    expect(tab).toContain('lucide-react');
    expect(gauge).toContain('lucide-react');
    for (const f of [tab, gauge]) {
      expect(f).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u); // bloc emoji système
      expect(f).not.toMatch(/[⌂▤◇⚒⊘]/u); // les glyphes anti-tofu v28 partent aussi
    }
  });
});

describe('LOT 2 — Slim HUD + barre nav (kit : 4 jauges 1-tap → tiroirs, calculateur Encaisser)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const gauge = require('fs').readFileSync('components/header/GaugeBar.tsx', 'utf8');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const tab = require('fs').readFileSync('components/navigation/TabBar.tsx', 'utf8');

  it('Slim HUD : 4 jauges PS/PA/PE/ESP, réglage en TIROIR, Héroïsme dans le tiroir ESP', () => {
    expect(gauge).toContain("{ cle: 'ps', nom: 'PS'");
    expect(gauge).toContain("{ cle: 'pa', nom: 'PA'");
    expect(gauge).toContain("{ cle: 'pe', nom: 'PE'");
    expect(gauge).toContain("{ cle: 'pes', nom: 'ESP'");
    expect(gauge).toContain('tiroir === \'pes\''); // Héroïsme = 5e jauge discrète
    expect(gauge).not.toMatch(/<Gauge[^/]*nom="Héroïsme"[^/]*\/>\s*<\/div>\s*<\/header>/s);
  });

  it('badge doré +N sur DÉPASSEMENT de jauge', () => {
    expect(gauge).toContain('+{cur - max}');
    expect(gauge).toContain('#F5B82E');
  });

  it('calculateur « Encaisser dégâts » : aperçu LIVE via le moteur PUR applyDamage (zéro calcul local)', () => {
    expect(gauge).toContain('applyDamage(character, { degats, perceArmure: perce ? 999 : 0 })');
    expect(gauge).toContain('degatsApresCdF');
    expect(gauge).toContain('degatsSurPA');
    expect(gauge).toContain('psPerdusTranche');
    expect(gauge).toContain('Perce-armure'); // toggle
    expect(gauge).toContain("subirDegats({ degats, perceArmure: perce ? 999 : 0 })");
  });

  it('nav basse : h-16 + safe-area, filet OR sur l\u2019onglet actif, Équipement actif sur /materiel ET /equipement', () => {
    expect(tab).toContain("style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}");
    expect(tab).toContain('relative flex h-16');
    expect(tab).toContain("style={{ background: '#F5B82E'");
    expect(tab).toContain("pathname.startsWith('/personnage/materiel')"); // fix état grisé
  });
});
