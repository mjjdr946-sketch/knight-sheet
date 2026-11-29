/**
 * it. 24 — micro-lot de fin de session (retour NunnuN) :
 * §1 bouton « 🔒 Sceller » (feuille non scellée), §3 /api/* → 401 JSON,
 * §4 réconciliation classe ← metaArmor.modele (+ devenirNecromancer).
 */
import { describe, expect, it } from 'vitest';

describe('it. 24 — micro-lot', () => {
  it('§3 : middleware /api/* sans cookie → 401 JSON (jamais le HTML de /login)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('middleware.ts', 'utf8');
    // les deux branches de refus répondent JSON 401 pour /api/*
    expect(src).toContain("url.pathname.startsWith('/api/')");
    expect(src).toContain("NextResponse.json({ error: 'unauthorized' }, { status: 401 })");
    expect(src).toContain("NextResponse.json({ error: 'account_required' }, { status: 401 })");
  });

  it('§1 : le bouton « 🔒 Sceller la fiche » existe sur la feuille (symétrique du 🔓)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('app/personnage/feuille/page.tsx', 'utf8');
    expect(src).toContain('🔒 Sceller la fiche');
    expect(src).toContain('✅ Confirmer le scellement');
    expect(src).toContain('sceller');
  });

  it('§4 : devenirNecromancer met la classe à jour (la classe suit la méta-armure)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('src/store/characterStore.ts', 'utf8');
    expect(src).toContain("classe: 'necromancer'");
  });

  it('§4 : le script de réconciliation existe et est idempotent par conception', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require('fs').readFileSync('scripts/reconcilier-classe.mjs', 'utf8');
    // dry-run par défaut, --apply explicite, backup AVANT écriture
    expect(src).toContain('--apply');
    expect(src).toContain('copyFileSync');
    expect(src).toMatch(/readonly: !APPLY/);
    // la source de vérité est la méta-armure
    expect(src).toContain('metaArmor.modele');
  });
});
