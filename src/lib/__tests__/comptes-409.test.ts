/**
 * v27 annexe d — exécution RÉELLE du handler POST /api/comptes.
 * Avant : le 409 n'était vérifié que par garde de source (grep du fichier).
 * Ici : le handler est appelé avec la DB et la session mockées — le code
 * HTTP 409 est prouvé, casse-insensible, comme promis au livrable.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Couche DB mockée : aucune écriture disque pendant les tests
vi.mock('@/lib/db', () => ({
  compteParNom: vi.fn(() => undefined),
  tousComptes: vi.fn(() => []),
  creerCompte: vi.fn((nom: string) => ({ ok: true, compte: { id: 'c1', nom, role: 'joueur' } })),
}));
vi.mock('@/lib/session', () => ({
  creerTokenSession: vi.fn(async () => 'token-test'),
}));

import { POST } from '../../../app/api/comptes/route';
import { compteParNom } from '@/lib/db';

/** Fabrique une requête minimale : le handler n'utile que req.json() */
function reqAvec(body: unknown) {
  return { json: async () => body } as Parameters<typeof POST>[0];
}

describe('POST /api/comptes — creer:true sur nom déjà pris → 409 (v27 annexe d)', () => {
  beforeEach(() => {
    vi.mocked(compteParNom).mockReset();
    vi.mocked(compteParNom).mockReturnValue(null as unknown as ReturnType<typeof compteParNom>);
  });

  it('refuse avec 409 casse-insensible (vibe-test ≡ Vibe-Test)', async () => {
    vi.mocked(compteParNom).mockReturnValue({ id: 'c1', nom: 'Vibe-Test', role: 'joueur' });
    const rep = await POST(reqAvec({ nom: 'vibe-test', creer: true }));
    expect(rep.status).toBe(409);
    const corps = (await rep.json()) as { message: string };
    expect(corps.message).toContain('Vibe-Test');
  });

  it('connexion simple (SANS creer) sur un nom existant → 200 + cookie posé', async () => {
    vi.mocked(compteParNom).mockReturnValue({ id: 'c1', nom: 'Vibe-Test', role: 'joueur' });
    const rep = await POST(reqAvec({ nom: 'vibe-test' }));
    expect(rep.status).toBe(200);
    const corps = (await rep.json()) as { ok: boolean };
    expect(corps.ok).toBe(true);
    expect(rep.cookies.get('sheet-auth')).toBeDefined();
  });

  it('nom trop court → 400 (jamais de silence)', async () => {
    const rep = await POST(reqAvec({ nom: 'a' }));
    expect(rep.status).toBe(400);
  });

  it('compte inconnu sans creer → auto-provisionnement 200 (HOTFIX conservé)', async () => {
    const rep = await POST(reqAvec({ nom: 'nouveau-joueur' }));
    expect(rep.status).toBe(200);
    const corps = (await rep.json()) as { compte: { nom: string } };
    expect(corps.compte.nom).toBe('nouveau-joueur');
  });
});
