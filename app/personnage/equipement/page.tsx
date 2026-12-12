'use client';

/**
 * ⚒ Équipement — le VRAI catalogue (prompt v17) : parcourir et ACHETER.
 * 3 sections drill-down avec compteurs, recherche textuelle, badges
 * d'accessibilité, achats réels (PG débités, sync serveur via subscriber).
 */
import { useMemo, useState } from 'react';
import Accordion from '../../../components/ui/Accordion';
import { useCharacterStore } from '@/store/characterStore';
import { armesArsenal } from '../../../src/data/weapons';
import { NOUVEL_ARSENAL_2038, ARMES_PRESTIGE, RELIQUES_ESPOIR, MODULES_PRESTIGE } from '../../../src/data/arsenal-2038';
import { catalogueModules } from '../../../src/data/modules';
import { META_ARMURES, NOMS_ARMURES } from '../../../src/data/meta-armures';
import { validerEquipement, raisonRefusAchat, sousCategorieArme } from '@/engine/equipement';
import type { Weapon, ArmorModule, ModuleCategory } from '@/types/character';

/** Badge d'accessibilité (prompt v17 §3) */
function Badge({ a, prestige }: { a: 'standard' | 'avance' | 'rare'; prestige?: boolean }) {
  const styles = {
    standard: 'border-zinc-600 text-zinc-400',
    avance: 'border-sky-700 text-sky-300',
    rare: 'border-amber-700 text-amber-300',
  };
  return <span className={`rounded border px-1 text-[9px] uppercase tracking-wider ${styles[a]}`}>{prestige ? 'Table Ronde' : a}</span>;
}

export default function EquipementPage() {
  const character = useCharacterStore((s) => s.character);
  const acheterArmeCatalogue = useCharacterStore((s) => s.acheterArmeCatalogue);
  const acheterModuleCatalogue = useCharacterStore((s) => s.acheterModuleCatalogue);
  const equiperArme = useCharacterStore((s) => s.equiperArme);
  const activerModule = useCharacterStore((s) => s.activerModule);
  const [recherche, setRecherche] = useState('');
  const [message, setMessage] = useState('');
  // v27 §5 (recette S23) : le changement de méta-armure QUITTE la Feuille et
  // vit ICI — avec sa modale de confirmation (règles p.129-131).
  const changerArmure = useCharacterStore((s) => s.changerArmure);
  const devenirNecromancer = useCharacterStore((s) => s.devenirNecromancer);
  const [armureEnAttente, setArmureEnAttente] = useState<string | null>(null);

  // Catalogue complet : livre de base + 2038 + prestige (Table Ronde)
  // v28 E5 : TRI ALPHABÉTIQUE (plus l'ordre du fichier de données)
  const catalogueArmes: Weapon[] = useMemo(
    () => [...armesArsenal, ...NOUVEL_ARSENAL_2038, ...ARMES_PRESTIGE]
      .sort((x, y) => x.nom.localeCompare(y.nom, 'fr')),
    [],
  );
  const possedees = useMemo(() => new Set(character.armes.map((a) => a.nom)), [character.armes]);

  const filtre = (texte: string) => texte.toLowerCase().includes(recherche.toLowerCase());

  // IT. 22 §7 : filtre par CATÉGORIE des équipements achetés ET achetables
  const [categorieFiltre, setCategorieFiltre] = useState<'toutes' | 'contact' | 'tir'>('toutes');
  // v28 E5 : sous-catégories en LISTE DÉROULANTE (armes : 1 main / 2 mains /
  // distance / grenades ; modules : catégories du digest p.130)
  const [sousCategorie, setSousCategorie] = useState<'toutes' | 'une-main' | 'deux-mains' | 'distance' | 'grenade'>('toutes');
  const [categorieModule, setCategorieModule] = useState<ModuleCategory | 'toutes'>('toutes');
  // v28 E5 : modale de description AGRANDIE et lisible (clic sur un objet)
  const [objetConsulte, setObjetConsulte] = useState<{ titre: string; description: string } | null>(null);
  // v28 E5 : filtre par RARETÉ (standard / avancé / rare / Table Ronde)
  const [rareteFiltre, setRareteFiltre] = useState<'toutes' | 'standard' | 'avance' | 'rare' | 'prestige'>('toutes');
  // v28 E6 : confirmation avant la transition IRRÉVERSIBLE Necromancer (2038 p.21)
  const [necroEnAttente, setNecroEnAttente] = useState(false);

  const armesFiltrees = catalogueArmes
    // v29 LOT 1 §2 (bug recette) : le filtre « tir » correspond au type 'distance'
    // du modèle — l'égalité brute a.type === 'tir' ne renvoyait JAMAIS rien
    .filter((a) => categorieFiltre === 'toutes' || a.type === (categorieFiltre === 'tir' ? 'distance' : categorieFiltre))
    .filter((a) => sousCategorie === 'toutes' || sousCategorieArme(a) === sousCategorie)
    .filter((a) => {
      const tableRonde = ARMES_PRESTIGE.some((p) => p.id === a.id);
      if (rareteFiltre === 'toutes') return true;
      if (rareteFiltre === 'prestige') return tableRonde;
      return a.accessibilite === rareteFiltre;
    })
    .filter((a) => filtre(`${a.nom} ${a.effets.join(' ')}`));
  const modulesFiltres = catalogueModules
    .filter((m) => (rareteFiltre === 'toutes' || rareteFiltre === 'standard' ? true : m.accessibilite === rareteFiltre))
    .filter((m) => categorieModule === 'toutes' || m.categorie === categorieModule)
    .filter((m) => filtre(`${m.nom} ${m.categorie}`))
    .sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));

  const exec = (fn: () => { ok: boolean; message: string }) => setMessage(fn().message);

  // v29 LOT 4 (kit) : DEUX SOUS-ONGLETS — Mon Armure (modules ON/OFF, coûts PE)
  // / Armurerie (recherche + filtres catégorie + rareté en carrousel)
  const [sousOngletEquip, setSousOngletEquip] = useState<'armure' | 'armurerie'>('armure');
  const barreOngletsEquip = (
    <div className="chanfrein flex overflow-hidden border border-zinc-700 bg-zinc-950 text-xs font-bold uppercase tracking-widest">
      {([['armure', 'Mon Armure'], ['armurerie', 'Armurerie']] as const).map(([cle, libelle]) => (
        <button
          key={cle}
          type="button"
          onClick={() => setSousOngletEquip(cle)}
          className={`min-h-[48px] flex-1 ${sousOngletEquip === cle ? 'bg-[#F5B82E] text-black' : 'text-zinc-400 active:bg-zinc-800'}`}
        >
          {libelle}
        </button>
      ))}
    </div>
  );

  // IT. 22 §7 : boutons de filtre par catégorie (armes de contact / armes de tir)
  const boutonsFiltre = (
    <div className="flex gap-1.5">
      {(['toutes', 'contact', 'tir'] as const).map((cat) => (
        <button
          key={cat}
          type="button"
          onClick={() => setCategorieFiltre(cat)}
          className={`min-h-[44px] flex-1 rounded-lg border px-2 text-xs ${categorieFiltre === cat ? 'border-neon-cyan bg-neon-cyan/10 text-neon-cyan' : 'border-zinc-700 text-zinc-400'}`}
        >
          {cat === 'toutes' ? 'Toutes' : cat === 'contact' ? 'Contact' : 'Tir'}
        </button>
      ))}
    </div>
  );

  // v27 §5 (recette S21) : filtre par RARETÉ — standard / avancé / rare / Table Ronde.
  // v29 LOT 4 (kit) : rareté en CARROUSEL HORIZONTAL (puces qui défilent).
  const boutonsRarete = (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {(['toutes', 'standard', 'avance', 'rare', 'prestige'] as const).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => setRareteFiltre(r)}
          className={`min-h-[44px] shrink-0 rounded-full border px-3 text-xs ${rareteFiltre === r ? 'border-amber-600 bg-amber-600/10 text-amber-400' : 'border-zinc-700 text-zinc-400'}`}
        >
          {r === 'toutes' ? 'Toutes' : r === 'standard' ? 'Standard' : r === 'avance' ? 'Avancé' : r === 'rare' ? 'Rare' : 'Table Ronde'}
        </button>
      ))}
    </div>
    );

    return (
    <div className="space-y-4">
    {/* v29 LOT 4 : les filtres/recherche appartiennent à l'ARMURERIE */}
      {sousOngletEquip === 'armurerie' && (
      <>
      {/* PG disponibles + recherche */}
      <div className="flex items-center gap-2">
        <span className="rounded-lg border border-neon-gold/50 bg-neon-gold/10 px-3 py-1.5 text-sm font-bold text-neon-gold">{character.gloire} PG</span>
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher (nom ou effet)…"
          className="min-h-[44px] flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white" />
      </div>
      {/* v27 §5 : filtres type (contact/tir) + rareté — CORRECTIF : le filtre
          catégorie de l'it. 22 §7 existait mais n'était JAMAIS rendu dans le JSX. */}
      {boutonsFiltre}
      {boutonsRarete}
      </>
      )}

      {barreOngletsEquip}
      {/* v29 fix devops : le bandeau de retour (Activer/Désactiver dépense des PE !)
          est remonté AU-DESSUS des deux sous-onglets — sinon l'action sur « Mon
          armure » est muette (régression du KO « clic = zéro feedback »). */}
      {message && (
        <p role="status" aria-live="polite"
          className="sticky top-0 z-20 rounded-lg border border-neon-cyan/40 bg-zinc-950/95 p-2 text-xs text-neon-cyan shadow-lg backdrop-blur">
          {message}
        </p>
      )}
      {/* ─── v29 LOT 4 : SOUS-ONGLET « MON ARMURE » — modules ON/OFF, coûts PE ── */}
      {sousOngletEquip === 'armure' && (
      <>
      {/* ─── 1. Mon armure (prompt v17 §1) ─────────────────────────── */}
      <Accordion titre="Mon armure" compteur={character.modules.length} ouvertParDefaut accent="cyan">
        <div className="space-y-2">
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-300">
            <b className="text-white uppercase">{character.metaArmor.modele}</b> · {character.metaArmor.paTotal} PA · {character.metaArmor.peTotal} PE · CdF {character.metaArmor.cdfTotal}
          </div>
          {character.modules.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
              <div>
                <p className="text-xs text-white">{m.nom} {m.etat === 'actif' && <span className="text-neon-cyan">● actif</span>}</p>
                <p className="text-[10px] text-zinc-500">{m.coutPE ? `${m.coutPE} PE` : 'sans énergie'} · {m.duree}</p>
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => { const ok = activerModule(m.id, m.etat !== 'actif'); setMessage(ok ? (m.etat !== 'actif' ? m.nom + ' activé' : m.nom + ' désactivé') : 'Activation impossible'); }}
                  className="min-h-[44px] rounded-lg bg-neon-cyan/15 px-2.5 text-[11px] text-neon-cyan active:bg-neon-cyan/25">
                  {m.etat === 'actif' ? 'Désactiver' : 'Activer'}
                </button>
              </div>
            </div>
          ))}
          {character.modules.length === 0 && <p className="text-xs text-zinc-600">Aucun module installé — achète-en dans la section ci-dessous.</p>}
          <p className="text-[11px] text-zinc-600">Changer de méta-armure : section dédiée ci-dessous (modale de confirmation).</p>
        </div>
      </Accordion>
      </>
      )}

      {/* ─── SOUS-ONGLET « ARMURERIE » (suite) ─────────────────────────── */}
      {sousOngletEquip === 'armurerie' && (
      <>
      {/* ─── v29 LOT 1 §4 : VESTIAIRE — armements déjà acquis, VISIBLES EN TÊTE.
           Source UNIQUE : le catalogue filtré par `possedees` (pas de liste
           dupliquée — la règle « possedee vit DANS le catalogue » est conservée). */}
      <Accordion titre="Vestiaire — armements acquis" compteur={armesFiltrees.filter((a) => possedees.has(a.nom)).length} accent="cyan">
        <div className="space-y-1.5">
          {armesFiltrees.filter((a) => possedees.has(a.nom)).map((a) => {
            const instanceInv = character.armes.find((ar) => ar.nom === a.nom);
            const dejaEquipee = !!instanceInv?.equipee;
            return (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
                <div>
                  <p className="text-xs text-white">{a.nom}</p>
                  <p className="text-[10px] text-zinc-500">{a.degats.nombre}D6+{a.degats.bonus} · {a.violence.nombre}D6+{a.violence.bonus} · {a.portee}</p>
                </div>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${dejaEquipee ? 'bg-neon-cyan/15 text-neon-cyan' : 'border border-zinc-700 text-zinc-500'}`}>
                  {dejaEquipee ? 'ACTIF' : 'réserve'}
                </span>
              </div>
            );
          })}
          {armesFiltrees.filter((a) => possedees.has(a.nom)).length === 0 && (
            <p className="text-xs text-zinc-600">Aucun armement acquis — le catalogue ci-dessous est le magasin.</p>
          )}
        </div>
      </Accordion>

      {/* ─── 2. Catalogue d'armes (prompt v17 §1) ─────────────────────── */}
      <Accordion titre="Catalogue d'armes" compteur={armesFiltrees.length} accent="cyan">
        {/* v28 E5 : sous-catégories en LISTE DÉROULANTE (1 main / 2 mains / distance / grenades) */}
        <select
          value={sousCategorie}
          onChange={(e) => setSousCategorie(e.target.value as typeof sousCategorie)}
          aria-label="Sous-catégorie d'armes"
          className="mb-2 min-h-[48px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white"
        >
          <option value="toutes">Toutes sous-catégories</option>
          <option value="une-main">Armes 1 main</option>
          <option value="deux-mains">Armes 2 mains</option>
          <option value="distance">Armes de distance</option>
          <option value="grenade">Grenades</option>
        </select>
        <div className="space-y-1.5">
          {armesFiltrees.map((a) => {
            const possedee = possedees.has(a.nom);
            // instance de l'inventaire : équipée ou non (une arme à deux mains en
            // main empêche tout autre équipement → il FAUT pouvoir la déséquiper)
            const instanceInv = character.armes.find((ar) => ar.nom === a.nom);
            const dejaEquipee = !!instanceInv?.equipee;
            const tableRonde = ARMES_PRESTIGE.some((p) => p.id === a.id);
            const releve = RELIQUES_ESPOIR.some((r) => r.nom.includes(a.nom));
            return (
              <div key={a.id} className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
                <div className="flex items-center justify-between">
                  <div className="min-w-0 flex-1">
                    {/* v28 E5 : clic sur un objet → modale de description AGRANDIE */}
                    <button type="button" onClick={() => setObjetConsulte({ titre: a.nom, description: a.effets.length > 0 ? `${a.effets.join(' · ')}` : 'Aucun effet listé (digest Arsenal).' })}
                      className="block max-w-full truncate text-left text-xs text-white underline decoration-zinc-600 underline-offset-2 active:text-neon-cyan">
                      {a.nom} <Badge a={a.accessibilite} prestige={tableRonde || releve} />
                    </button>
                    <p className="text-[10px] text-zinc-500">{a.degats.nombre}D6+{a.degats.bonus} · {a.violence.nombre}D6+{a.violence.bonus} · {a.portee}{a.effets.length > 0 ? ` · ${a.effets.slice(0, 3).join(', ')}` : ''}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    {!possedee && (
                      raisonRefusAchat(character, a.coutPG, a.accessibilite) === null ? (
                        <button type="button" onClick={() => exec(() => acheterArmeCatalogue(a))}
                          className="min-h-[44px] rounded-lg bg-neon-gold/15 px-2.5 text-[11px] font-bold text-neon-gold active:bg-neon-gold/25">
                          Acheter {a.coutPG} PG
                        </button>
                      ) : (
                        /* v28 E7 : objet interdit par le PALIER (avancé = 100 PG
                           cumulés, rare = 300) OU le prix — visible, GRISÉ, avec
                           la raison affichée (pas de bouton muet). */
                        <button type="button" disabled title={raisonRefusAchat(character, a.coutPG, a.accessibilite) ?? ''}
                          className="min-h-[44px] rounded-lg border border-zinc-700 px-2.5 text-[11px] text-zinc-600 opacity-60">
                          {a.coutPG} PG — {raisonRefusAchat(character, a.coutPG, a.accessibilite)}
                        </button>
                      )
                    )}
                    {possedee && dejaEquipee && (
                      <button type="button" onClick={() => {
                        setMessage(equiperArme(instanceInv!.id, false) ? `${a.nom} déséquipée` : 'Déséquipement impossible');
                      }}
                        className="min-h-[44px] rounded-lg border border-zinc-600 px-2.5 text-[11px] text-zinc-300 active:bg-zinc-800">
                        Déséquiper
                      </button>
                    )}
                    {possedee && !dejaEquipee && (
                      <button type="button" onClick={() => {
                        // IT. 22 §7 : équiper l'INSTANCE de l'inventaire (son id
                        // réel ≠ l'id du catalogue — avant : le PUT cherchait un
                        // id inexistant et refusait « Équipement impossible »)
                        // CORRECTIF ops : ce refus contredisait le store livré dans le
                        // même commit (equiperArme autorise l'équipement sur fiche
                        // scellée — action de jeu, FAQ p.453) ET le test E2E
                        // « XP → achat → Équiper → l'arme apparaît dans Combat » (8/8
                        // exigé avant déploiement). Deux chemins pour la même action
                        // (catalogue vs inventaire) doivent se comporter pareil.
                        const instance = character.armes.find((ar) => ar.nom === a.nom && !ar.equipee);
                        if (!instance) { setMessage('Déjà équipée'); return; }
                        // L'utilisateur doit savoir POURQUOI : « Équipement impossible »
                        // seul ne disait pas qu'une arme à deux mains occupe déjà les deux
                        // mains (cause du KO testeur « le bouton ne fait rien »).
                        const v = validerEquipement(character, { ...instance, equipee: true });
                        if (!v.ok) { setMessage(`Équipement impossible — ${v.raison ?? 'mains occupées'}`); return; }
                        const ok = equiperArme(instance.id, true);
                        setMessage(ok ? `${a.nom} équipée` : 'Équipement impossible');
                      }}
                        className="min-h-[44px] rounded-lg bg-neon-cyan/15 px-2.5 text-[11px] text-neon-cyan active:bg-neon-cyan/25">
                        Équiper
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Accordion>

      {/* ─── 3. Modules & améliorations (prompt v17 §1) ─────────────── */}
      <Accordion titre="Modules & améliorations" compteur={modulesFiltres.length} accent="cyan">
        {/* v28 E5 : catégories du digest p.130 en LISTE DÉROULANTE */}
        <select
          value={categorieModule}
          onChange={(e) => setCategorieModule(e.target.value as ModuleCategory | 'toutes')}
          aria-label="Catégorie de modules"
          className="mb-2 min-h-[48px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-sm text-white"
        >
          <option value="toutes">Toutes les catégories</option>
          <option value="deplacement">Déplacement</option>
          <option value="contact">Contact</option>
          <option value="distance">Distance</option>
          <option value="visee">Visée</option>
          <option value="defense">Défense</option>
          <option value="tactique">Tactique</option>
          <option value="utilitaire">Utilitaire</option>
          <option value="amelioration">Amélioration</option>
          <option value="automatise">Automatisé</option>
        </select>
        <div className="space-y-1.5">
          {modulesFiltres.map((m: ArmorModule) => (
            <div key={m.id} className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-2.5 py-2">
              <div className="flex items-center justify-between">
                <div className="min-w-0 flex-1">
                  {/* v28 E5 : clic sur un module → modale de description AGRANDIE */}
                  <button type="button" onClick={() => setObjetConsulte({ titre: m.nom, description: `${m.description}${m.coutPE ? ` Coût : ${m.coutPE} PE.` : ''}` })}
                    className="block max-w-full truncate text-left text-xs text-white underline decoration-zinc-600 underline-offset-2 active:text-neon-cyan">
                    {m.nom} <Badge a={m.accessibilite} />
                  </button>
                  <p className="text-[10px] text-zinc-500">{m.description.slice(0, 90)}…</p>
                </div>
                {raisonRefusAchat(character, m.coutPG, m.accessibilite) === null ? (
                  <button type="button" onClick={() => exec(() => acheterModuleCatalogue(m))}
                    className="min-h-[44px] rounded-lg bg-neon-gold/15 px-2.5 text-[11px] font-bold text-neon-gold active:bg-neon-gold/25">
                    Acheter {m.coutPG} PG
                  </button>
                ) : (
                  /* v28 E7 : module interdit par le PALIER OU le prix — visible,
                     GRISÉ, avec la raison affichée (pas de bouton muet). */
                  <button type="button" disabled title={raisonRefusAchat(character, m.coutPG, m.accessibilite) ?? ''}
                    className="min-h-[44px] rounded-lg border border-zinc-700 px-2.5 text-[11px] text-zinc-600 opacity-60">
                    {m.coutPG} PG — {raisonRefusAchat(character, m.coutPG, m.accessibilite)}
                  </button>
                )}
                </div>
                </div>
                ))}
        </div>
      </Accordion>

      {/* ─── 4. Reliques d'espoir (2038 p.35) ───────────────────────── */}
      <Accordion titre="Reliques d'espoir" compteur={RELIQUES_ESPOIR.length} accent="gold">
        <div className="space-y-1.5">
          {RELIQUES_ESPOIR.map((r) => (
            <div key={r.id} className="rounded-lg border border-amber-800/50 bg-zinc-900/60 px-2.5 py-2">
              <p className="text-xs text-white">{r.nom} <Badge a="rare" prestige /></p>
              <p className="text-[10px] text-zinc-500">{r.description} · {r.effets.join(' / ')}{r.special ? ` · ${r.special}` : ''}</p>
            </div>
          ))}
          <p className="text-[11px] text-zinc-600">Achat réservé aux chevaliers ≥ 300 PG, un exemplaire chacune (2038 p.35).</p>
        </div>
      </Accordion>

      {/* ─── 5. Modules de prestige (2038 pp.26-33) ─────────────────── */}
      <Accordion titre="Modules de prestige" compteur={MODULES_PRESTIGE.length} accent="gold">
        <div className="space-y-1.5">
          {MODULES_PRESTIGE.filter((m) => filtre(`${m.nom} ${m.description}`)).map((m) => (
            <div key={m.id} className="rounded-lg border border-amber-800/50 bg-zinc-900/60 px-2.5 py-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-white">{m.nom} <Badge a="rare" prestige /></p>
                  <p className="text-[10px] text-zinc-500">{m.description}</p>
                </div>
                <button type="button" onClick={() => exec(() => acheterModuleCatalogue({
                  ...catalogueModules[0]!, // gabarit de forme
                  id: `prestige-${m.id}`, nom: m.nom, coutPG: m.coutPG, slots: {},
                  description: m.description, accessibilite: 'rare',
                } as ArmorModule))}
                className="min-h-[44px] rounded-lg bg-neon-gold/15 px-2.5 text-[11px] font-bold text-neon-gold">
                  Acheter {m.coutPG} PG
                </button>
              </div>
            </div>
          ))}
          <p className="text-[11px] text-zinc-600">Table Ronde à 500 PG — aucun slot ; synergie si tous les modules d'un blason (2038 p.26).</p>
        </div>
      </Accordion>
      {/* ─── 1-bis. Changer de méta-armure (v27 §5, recette S23) ────────── */}
      {/* Le changement QUITTE la Feuille et vit ICI — modale de confirmation
          avec la liste PRÉCISE des resets (règles p.129-131). */}
      <Accordion titre="Changer de méta-armure" accent="gold" sousTitre="changement rare, soumis au MJ (p.129-131)">
        <div className="flex flex-wrap gap-1.5">
          {NOMS_ARMURES.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setArmureEnAttente(a.id)}
              disabled={character.metaArmor.modele === a.id}
              className={`min-h-[44px] rounded-lg border px-2.5 text-xs ${
                character.metaArmor.modele === a.id ? 'border-neon-cyan text-neon-cyan' : 'border-zinc-700 text-zinc-300'
              }`}
            >
              {a.nom}{character.metaArmor.modele === a.id ? ' (portée)' : ''}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-zinc-600">
          Un changement remet à zéro : jauges max, OD de base, capacités actives, modules slotés (p.130).
          PG cumulés, identité et armes de l'inventaire sont conservés.
        </p>
      </Accordion>

      {/* ─── 1-ter. Transition Necromancer (annexe e v27 + E6 v28) ──────── */}
      {/* Armure Sarcophage — transformation DÉFINITIVE (2038 p.21) : la modale
          de confirmation s'ouvre AVANT toute application. */}
      {character.metaArmor.modele !== 'necromancer' && (
        <button
          type="button"
          onClick={() => setNecroEnAttente(true)}
          className="min-h-[48px] w-full rounded-lg border border-fuchsia-900/60 bg-fuchsia-950/30 text-xs font-semibold uppercase tracking-widest text-fuchsia-300 active:bg-fuchsia-900/40"
        >
          ☠ Devenir Necromancer — investir l'Armure Sarcophage (2038 p.21, irréversible)
        </button>
      )}

      {/* Modale de confirmation du changement de méta-armure (S23) */}
      {armureEnAttente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-zinc-700 bg-zinc-950 p-4">
            <p className="font-display text-sm text-neon-gold">Changer de méta-armure ?</p>
            <p className="text-xs text-zinc-300">
              L'armure actuelle devient <b className="text-white">{META_ARMURES[armureEnAttente]?.modele ?? armureEnAttente}</b>. Sera remis à zéro / recalculé :
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-zinc-500">
              <li>Jauges max : PA {META_ARMURES[armureEnAttente]?.paTotal} · PE {META_ARMURES[armureEnAttente]?.peTotal}</li>
              <li>Overdrives → OD de base de la nouvelle armure</li>
              <li>Capacités spécifiques de l'ancienne armure — désactivées</li>
              <li>Modules slotés — déséquipés (slots différents)</li>
            </ul>
            <p className="text-[11px] text-zinc-500">✓ Conservé : PG cumulés, identité, armes de l'inventaire.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setArmureEnAttente(null)}
                className="min-h-[48px] rounded-lg border border-zinc-700 text-xs text-zinc-300 active:bg-zinc-800">
                Annuler
              </button>
              <button type="button" onClick={() => { changerArmure(armureEnAttente); setArmureEnAttente(null); setMessage(`Méta-armure changée : ${META_ARMURES[armureEnAttente]?.modele ?? armureEnAttente}`); }}
                className="min-h-[48px] rounded-lg bg-neon-gold/20 text-xs font-bold text-neon-gold active:bg-neon-gold/30">
                Confirmer le changement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v28 E5 : modale de description AGRANDIE et lisible — texte complet,
          jamais tronqué, lisible en mobile (≥16 px). */}
      {objetConsulte && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-md space-y-3 rounded-xl border border-neon-cyan/40 bg-zinc-950 p-4">
            <p className="font-display text-base text-neon-cyan">{objetConsulte.titre}</p>
            <p className="text-sm leading-relaxed text-zinc-200">{objetConsulte.description}</p>
            <button type="button" onClick={() => setObjetConsulte(null)}
              className="min-h-[48px] w-full rounded-lg bg-neon-cyan/15 text-sm font-bold text-neon-cyan active:bg-neon-cyan/25">
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* v28 E6 : confirmation OBLIGATOIRE avant la transition Necromancer —
          l'Armure Sarcophage est IRRÉVERSIBLE (jamais deux fois, 2038 p.21). */}
      {necroEnAttente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal>
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-fuchsia-900/60 bg-zinc-950 p-4">
            <p className="font-display text-sm text-fuchsia-300">☠ Devenir Necromancer ?</p>
            <p className="text-xs text-zinc-300">
              La transition vers l'<b className="text-white">Armure Sarcophage</b> est IRRÉVERSIBLE
              — jamais deux fois (2038 p.21).
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-zinc-500">
              <li>Armure actuelle + capacités + OD : perdus (Sarcophage investie)</li>
              <li>OD libres « Plus fort que la chair » : à répartir au MJ (2038 p.21)</li>
              <li>Dotation de modules gratuits selon les PG ({character.gloire} PG)</li>
            </ul>
            <p className="text-[11px] text-zinc-500">✓ Conservé : nom, PG, XP, armes de l'inventaire.</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setNecroEnAttente(false)}
                className="min-h-[48px] rounded-lg border border-zinc-700 text-xs text-zinc-300 active:bg-zinc-800">
                Annuler
              </button>
              <button type="button" onClick={() => { setMessage(devenirNecromancer().message); setNecroEnAttente(false); }}
                className="min-h-[48px] rounded-lg bg-fuchsia-900/50 text-xs font-bold text-white active:bg-fuchsia-900/70">
                Confirmer la transition
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
