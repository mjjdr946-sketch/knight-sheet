import { test, expect } from '@playwright/test';

/**
 * ops (2026-11-30) — test de non-régression du KO bloquant v27 §3 :
 * la case « Jet avec opposition » était câblée sur `setAvecOpposition(!checked)`,
 * donc impossible à cocher → `jetLibre` restait vrai → le bouton « Porter les
 * dégâts » (et l'application des dégâts, l'auto-application ayant été retirée
 * en v27) était inatteignable en production.
 *
 * Ce test échoue sur le code d'avant le correctif (case jamais cochée).
 */
test('ops — opposition cochable → « Porter les dégâts » s’arme sur une touche et ne peut servir qu’une fois', async ({ page }) => {
  // ── Fiche fraîche : le combat exige un chevalier scellé
  await page.goto('/quijoue');
  await page.getByRole('button', { name: '+ Créer un nouveau compte' }).click();
  await page.locator('input').first().fill(`e2e-oppo-${Date.now()}`);
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/quijoue'), { timeout: 60_000 });
  await page.getByRole('button', { name: /Créer mon premier chevalier/ }).click();
  await page.getByRole('button', { name: 'Démarrer la création' }).click();
  await page.locator('input').first().click();
  await page.locator('input').first().pressSequentially('Duelliste E2E');
  for (let i = 0; i < 9; i++) {
    await page.getByRole('button', { name: 'Étape suivante' }).click();
  }
  await page.getByRole('button', { name: /Sceller et jouer/ }).click();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 30_000 });

  await page.goto('/personnage/combat');

  // ── 1. v29 LOT 3 : le switch pilule se coche vraiment (KO historique :
  //     case native jamais cochée — remplacée par role="switch")
  const switchOpposition = page.getByRole('switch', { name: /Jet avec opposition/ });
  await switchOpposition.click();
  await expect(switchOpposition, 'le switch « Jet avec opposition » doit rester coché').toHaveAttribute('aria-checked', 'true');

  // ── 2. Le STEPPER d'opposition du MJ apparaît alors (v29 LOT 3 : − / valeur / +)
  const valeurOpposition = page.locator('#opposition');
  await expect(valeurOpposition).toBeVisible();
  const plus = page.getByRole('button', { name: 'Ajouter 1 au seuil' });
  await plus.click(); // 0 → 1
  await expect(valeurOpposition).toHaveText('1');

  // ── 3. Un jet de touche arme le bouton « Porter les dégâts »
  // (v29 LOT 3 : le résultat s'ouvre en BOTTOM SHEET — le refermer entre les
  // réessais, sinon la modale intercepte le clic suivant)
  let arme = false;
  for (let essai = 0; essai < 10 && !arme; essai++) {
    await page.getByRole('button', { name: /Lancer l'attaque/ }).click();
    arme = await page
      .getByRole('button', { name: 'Porter les dégâts' })
      .isVisible()
      .catch(() => false);
    if (!arme) {
      await page.getByRole('button', { name: 'Fermer' }).click().catch(() => { /* pas de feuille ouverte */ });
      await page.waitForTimeout(300);
    }
  }
  expect(arme, '« Porter les dégâts » doit apparaître sur une touche (10 jets vs opposition 1)').toBe(true);

  // ── 4. Clic → dégâts affichés + bouton retiré (pas de double frappe)
  await page.getByRole('button', { name: 'Porter les dégâts' }).click();
  await expect(page.getByText('Dégâts portés (à reporter au MJ)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Porter les dégâts' })).toHaveCount(0);
});
