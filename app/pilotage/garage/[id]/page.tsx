import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ExternalLink,
  FileText,
  MessageSquare,
} from "lucide-react";
import {
  ficheGarage,
  jetonPilotage,
  type DevisPilotage,
  type DossierPilotage,
  type FicheGarage,
} from "@/lib/admin";
import { lienSuivi } from "@/lib/config";
import { statutConfig } from "@/lib/statuts";
import { cn, formatDate, formatDateTime, formatEuros, formatImmat } from "@/lib/utils";
import { StatutBadge } from "@/components/StatutBadge";
import { ComposerMessage } from "@/components/pilotage/ComposerMessage";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Fiche garage · Pilotage",
  robots: { index: false, follow: false },
};

const PLANS: Record<string, { libelle: string; classe: string }> = {
  trial: { libelle: "Essai", classe: "bg-amber-400/15 text-amber-300 ring-amber-400/30" },
  atelier: { libelle: "Atelier", classe: "bg-white/10 text-white ring-white/20" },
  pro: { libelle: "Pro", classe: "bg-accent-500 text-white ring-accent-500" },
  expired: { libelle: "Expiré", classe: "bg-white/5 text-primary-300 ring-white/10" },
};

const DEVIS_STATUT: Record<string, { libelle: string; classe: string }> = {
  en_attente: { libelle: "En attente", classe: "bg-amber-50 text-amber-700 ring-amber-200" },
  accepte: { libelle: "Accepté", classe: "bg-green-50 text-green-700 ring-green-200" },
  refuse: { libelle: "Refusé", classe: "bg-red-50 text-red-700 ring-red-200" },
};

/* ── Briques ─────────────────────────────────────────────────────────── */

function Section({
  id,
  titre,
  detail,
  className,
  children,
}: {
  id?: string;
  titre: string;
  detail?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-6 rounded-xl border border-slate-200 bg-white shadow-card",
        className
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-slate-100 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink">{titre}</h2>
        {detail && <div className="text-xs text-slate-500">{detail}</div>}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Vide({ children }: { children: React.ReactNode }) {
  return <p className="py-1 text-sm text-slate-400">{children}</p>;
}

function SousTitre({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-500">
      {children}
    </h3>
  );
}

function Chiffre({
  libelle,
  valeur,
  detail,
  accent,
}: {
  libelle: string;
  valeur: string;
  detail?: string;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wider text-primary-300">
        {libelle}
      </p>
      <p
        className={cn(
          "mt-1 font-display text-2xl font-bold tabular-nums tracking-tight",
          accent ? "text-accent-400" : "text-white"
        )}
      >
        {valeur}
      </p>
      {detail && <p className="mt-0.5 truncate text-xs text-primary-300">{detail}</p>}
    </div>
  );
}

function ChipDevis({ statut }: { statut: string }) {
  const s = DEVIS_STATUT[statut] ?? { libelle: statut, classe: "bg-slate-100 text-slate-600 ring-slate-200" };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        s.classe
      )}
    >
      {s.libelle}
    </span>
  );
}

/* ── Contenu d'un dossier ────────────────────────────────────────────── */

function Conversation({ messages }: { messages: DossierPilotage["messages"] }) {
  if (messages.length === 0) return <Vide>Aucun message échangé.</Vide>;
  return (
    <ol className="scrollbar-thin max-h-96 space-y-2 overflow-y-auto pr-1">
      {messages.map((m) => {
        const client = m.auteur === "client";
        return (
          <li key={m.id} className={cn("flex", client ? "justify-start" : "justify-end")}>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-3 py-2 text-sm",
                client
                  ? "rounded-bl-md bg-slate-100 text-ink"
                  : "rounded-br-md bg-primary-900 text-white"
              )}
            >
              <p className="whitespace-pre-wrap break-words">{m.contenu}</p>
              <p
                className={cn(
                  "mt-1 text-[10px]",
                  client ? "text-slate-500" : "text-primary-300"
                )}
              >
                {client ? "Client" : "Garage"} · {formatDateTime(m.created_at)}
                {!m.lu && " · non lu"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function CarteDevis({ devis }: { devis: DevisPilotage }) {
  return (
    <div className="rounded-lg border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-ink">{devis.numero}</span>
          {devis.type === "supplementaire" && (
            <span className="text-[11px] font-medium text-slate-500">supplémentaire</span>
          )}
          <ChipDevis statut={devis.statut} />
        </div>
        <span className="font-display font-bold tabular-nums text-ink">
          {formatEuros(devis.montant_ttc)}
          <span className="ml-1 text-[11px] font-medium text-slate-400">TTC</span>
        </span>
      </div>
      <div className="space-y-2 px-3 py-2.5 text-sm">
        {devis.description && (
          <p className="whitespace-pre-wrap break-words text-slate-700">{devis.description}</p>
        )}
        {devis.lignes.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {devis.lignes.map((l, i) => (
                  <tr key={i}>
                    <td className="py-1 pr-2 text-slate-700">{l.designation}</td>
                    <td className="whitespace-nowrap py-1 pr-2 text-right tabular-nums text-slate-500">
                      {l.quantite} × {formatEuros(l.prix_unitaire_ht)}
                    </td>
                    <td className="whitespace-nowrap py-1 text-right font-medium tabular-nums text-ink">
                      {formatEuros(l.quantite * l.prix_unitaire_ht)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
          <span>Créé le {formatDateTime(devis.created_at)}</span>
          <span className="tabular-nums">
            {formatEuros(devis.montant_ht)} HT · TVA {devis.tva_pct} %
          </span>
          {devis.signature_at && (
            <span className="text-green-700">
              Signé {devis.signe_par ? `par ${devis.signe_par} ` : ""}le{" "}
              {formatDateTime(devis.signature_at)}
            </span>
          )}
          {devis.facture_numero && (
            <span className="font-medium text-primary-700">
              Facture {devis.facture_numero} · {formatDate(devis.facture_at)}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

function Dossier({ d, ouvert }: { d: DossierPilotage; ouvert: boolean }) {
  const { dossier } = d;
  const messagesClient = d.messages.filter((m) => m.auteur === "client").length;
  return (
    <details
      open={ouvert}
      className="group rounded-xl border border-slate-200 bg-white shadow-card open:shadow-raised"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 marker:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500 sm:flex-nowrap">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="whitespace-nowrap rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold tracking-wide text-ink">
              {formatImmat(dossier.vehicule_immat)}
            </span>
            <span className="font-medium text-ink">
              {dossier.vehicule_marque} {dossier.vehicule_modele}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-slate-500">
            {dossier.client_nom} · entré le {formatDate(dossier.date_entree)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1" title="Messages">
            <MessageSquare className="h-3.5 w-3.5" />
            {d.messages.length}
          </span>
          <span className="inline-flex items-center gap-1" title="Devis">
            <FileText className="h-3.5 w-3.5" />
            {d.devis.length}
          </span>
          <span className="inline-flex items-center gap-1" title="Photos">
            <Camera className="h-3.5 w-3.5" />
            {d.photos.length}
          </span>
          <StatutBadge statut={dossier.statut} />
          <ChevronDown className="h-4 w-4 text-slate-400 transition group-open:rotate-180" />
        </div>
      </summary>

      <div className="grid gap-6 border-t border-slate-100 px-4 py-4 lg:grid-cols-2">
        <div className="space-y-5">
          <div>
            <SousTitre>Client et véhicule</SousTitre>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-500">Client</dt>
              <dd className="min-w-0 break-words text-ink">{dossier.client_nom}</dd>
              <dt className="text-slate-500">Téléphone</dt>
              <dd className="tabular-nums text-ink">{dossier.client_telephone ?? "—"}</dd>
              <dt className="text-slate-500">Email</dt>
              <dd className="min-w-0 break-words text-ink">{dossier.client_email ?? "—"}</dd>
              <dt className="text-slate-500">Kilométrage</dt>
              <dd className="tabular-nums text-ink">
                {dossier.kilometrage != null
                  ? `${dossier.kilometrage.toLocaleString("fr-FR")} km`
                  : "—"}
                {dossier.vehicule_annee ? ` · ${dossier.vehicule_annee}` : ""}
              </dd>
              <dt className="text-slate-500">Sortie prévue</dt>
              <dd className="text-ink">{formatDate(dossier.date_prevue_sortie)}</dd>
              {dossier.date_livraison && (
                <>
                  <dt className="text-slate-500">Livré le</dt>
                  <dd className="text-ink">{formatDate(dossier.date_livraison)}</dd>
                </>
              )}
            </dl>
            {dossier.motif_entree && (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <span className="font-medium text-ink">Motif : </span>
                {dossier.motif_entree}
              </p>
            )}
            {dossier.notes_internes && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <span className="font-medium">Notes internes : </span>
                {dossier.notes_internes}
              </p>
            )}
            <a
              href={lienSuivi(dossier.token_public)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-800"
            >
              Voir la page de suivi du client
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div>
            <SousTitre>
              Messages · {messagesClient} du client, {d.messages.length - messagesClient} du
              garage
            </SousTitre>
            <Conversation messages={d.messages} />
          </div>
        </div>

        <div className="space-y-5">
          <div>
            <SousTitre>Devis et factures</SousTitre>
            {d.devis.length === 0 ? (
              <Vide>Aucun devis.</Vide>
            ) : (
              <div className="space-y-3">
                {d.devis.map((x) => (
                  <CarteDevis key={x.id} devis={x} />
                ))}
              </div>
            )}
          </div>

          <div>
            <SousTitre>Historique des statuts</SousTitre>
            {d.historique.length === 0 ? (
              <Vide>Aucun changement de statut.</Vide>
            ) : (
              <ol className="space-y-2">
                {d.historique.map((h) => (
                  <li key={h.id} className="grid grid-cols-[auto_1fr] gap-x-2.5 text-sm">
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 rounded-full",
                        statutConfig(h.nouveau_statut).dot
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-ink">
                        {h.ancien_statut && (
                          <span className="text-slate-400">
                            {statutConfig(h.ancien_statut).label} →{" "}
                          </span>
                        )}
                        {statutConfig(h.nouveau_statut).label}
                      </p>
                      {h.note && (
                        <p className="break-words text-xs text-slate-600">{h.note}</p>
                      )}
                      <p className="text-xs text-slate-400">{formatDateTime(h.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <SousTitre>Photos</SousTitre>
            {d.photos.length === 0 ? (
              <Vide>Aucune photo.</Vide>
            ) : (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {d.photos.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <a href={p.url} target="_blank" rel="noreferrer" className="block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.url}
                        alt={p.legende ?? "Photo du dossier"}
                        loading="lazy"
                        className="aspect-square w-full max-w-full rounded-lg border border-slate-200 object-cover"
                      />
                    </a>
                    {(p.legende || !p.visible_client) && (
                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        {!p.visible_client && (
                          <span className="font-medium text-amber-700">Masquée · </span>
                        )}
                        {p.legende}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

/* ── Colonne latérale ────────────────────────────────────────────────── */

function InfosCompte({ f }: { f: FicheGarage }) {
  const g = f.garage;
  const lignes: [string, React.ReactNode][] = [
    ["Email", g.email ?? "—"],
    ["Téléphone", g.telephone ?? "—"],
    ["Mobile", g.telephone_mobile ?? "—"],
    ["Adresse", g.adresse ?? "—"],
    ["SIRET", g.siret ?? "—"],
    ["Inscrit le", formatDateTime(g.created_at)],
    ["Fin d'essai", formatDate(g.trial_ends_at)],
    ["Client Stripe", g.stripe_customer_id ?? "—"],
    ["Abonnement", g.stripe_subscription_id ?? "—"],
  ];
  return (
    <Section titre="Compte">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {lignes.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-slate-500">{k}</dt>
            <dd className="min-w-0 break-words text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {g.lien_avis && (
        <a
          href={g.lien_avis}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-800"
        >
          Lien d&apos;avis client
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
      {g.email && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ComposerMessage
            garageId={g.id}
            sujetDefaut="Fiavo — un point sur votre utilisation"
            messageDefaut={`Bonjour,\n\n\n\nL'équipe Fiavo`}
          />
        </div>
      )}
    </Section>
  );
}

function TousLesDevis({ f }: { f: FicheGarage }) {
  const lignes = f.dossiers
    .flatMap((d) => d.devis.map((x) => ({ x, dossier: d.dossier })))
    .sort((a, b) => new Date(b.x.created_at).getTime() - new Date(a.x.created_at).getTime());
  if (lignes.length === 0) return null;
  return (
    <Section titre="Tous les devis" detail={`${lignes.length} devis`}>
      <div className="-mx-5 overflow-x-auto px-5">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-slate-400">
              <th className="pb-2 font-medium">Numéro</th>
              <th className="pb-2 font-medium">Véhicule</th>
              <th className="pb-2 font-medium">Date</th>
              <th className="pb-2 text-right font-medium">TTC</th>
              <th className="pb-2 text-right font-medium">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lignes.map(({ x, dossier }) => (
              <tr key={x.id}>
                <td className="py-2 pr-3 font-mono text-xs text-ink">
                  {x.numero}
                  {x.facture_numero && (
                    <span className="block text-[11px] text-primary-600">
                      → {x.facture_numero}
                    </span>
                  )}
                </td>
                <td className="py-2 pr-3 text-slate-700">
                  {dossier.vehicule_marque} {dossier.vehicule_modele}
                  <span className="block text-xs text-slate-400">{dossier.client_nom}</span>
                </td>
                <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                  {formatDate(x.created_at)}
                </td>
                <td className="whitespace-nowrap py-2 pr-3 text-right font-medium tabular-nums text-ink">
                  {formatEuros(x.montant_ttc)}
                </td>
                <td className="py-2 text-right">
                  <ChipDevis statut={x.statut} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────── */

export default async function PageFicheGarage({ params }: { params: { id: string } }) {
  const jeton = jetonPilotage();
  const cookie = cookies().get("fiavo_pilo")?.value;
  if (!jeton || cookie !== jeton) notFound();

  const f = await ficheGarage(params.id);
  if (!f) notFound();

  const g = f.garage;
  const plan = PLANS[g.plan] ?? { libelle: g.plan, classe: "bg-white/10 text-white ring-white/20" };
  const tousDevis = f.dossiers.flatMap((d) => d.devis);
  const acceptes = tousDevis.filter((x) => x.statut === "accepte");
  const caAccepte = acceptes.reduce((s, x) => s + Number(x.montant_ttc), 0);
  const tousMessages = f.dossiers.flatMap((d) => d.messages);
  const recus = tousMessages.filter((m) => m.auteur === "client").length;
  const enCours = f.dossiers.filter((d) => d.dossier.statut !== "livre").length;
  const photos = f.dossiers.reduce((s, d) => s + d.photos.length, 0);
  const moisCourant = new Date().toISOString().slice(0, 7);
  const smsMois = f.sms.find((s) => s.mois === moisCourant)?.count ?? 0;
  const smsTotal = f.sms.reduce((s, x) => s + x.count, 0);
  // On déplie le dossier le plus récent qui a de la matière (échanges ou devis).
  const ouvertParDefaut = (
    f.dossiers.find((d) => d.messages.length > 0 || d.devis.length > 0) ?? f.dossiers[0]
  )?.dossier.id;
  const finEssai =
    g.plan === "trial" && g.trial_ends_at
      ? Math.ceil((new Date(g.trial_ends_at).getTime() - Date.now()) / 86400000)
      : null;

  return (
    <div className="min-h-screen bg-surface">
      <header className="bg-asphalt-950 text-white">
        <div className="mx-auto max-w-6xl px-4 pb-6 pt-6">
          <Link
            href="/pilotage"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-300 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Pilotage
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 break-words font-display text-3xl font-bold tracking-tight">
              {g.nom}
            </h1>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
                plan.classe
              )}
            >
              {plan.libelle}
            </span>
            {finEssai !== null && (
              <span
                className={cn(
                  "font-mono text-xs",
                  finEssai <= 2 ? "text-red-400" : "text-primary-300"
                )}
              >
                {finEssai > 0 ? `J-${finEssai}` : "essai terminé"}
              </span>
            )}
          </div>
          <p className="mt-1 break-words text-sm text-primary-300">
            {[g.email, g.telephone_mobile ?? g.telephone, g.adresse].filter(Boolean).join(" · ")}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Chiffre
              libelle="Dossiers"
              valeur={String(f.dossiers.length)}
              detail={`${enCours} en cours`}
            />
            <Chiffre
              libelle="Devis acceptés"
              valeur={`${acceptes.length}/${tousDevis.length}`}
              detail={
                tousDevis.length > 0
                  ? `${Math.round((acceptes.length / tousDevis.length) * 100)} % d'acceptation`
                  : "Aucun devis"
              }
            />
            <Chiffre libelle="CA accepté" valeur={formatEuros(caAccepte)} detail="TTC, devis signés" accent />
            <Chiffre
              libelle="Messages"
              valeur={String(tousMessages.length)}
              detail={`${recus} reçus · ${tousMessages.length - recus} envoyés`}
            />
            <Chiffre libelle="Photos" valeur={String(photos)} />
            <Chiffre libelle="SMS ce mois" valeur={String(smsMois)} detail={`${smsTotal} au total`} />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-ink">Dossiers</h2>
              <span className="text-xs text-slate-500">Du plus récent au plus ancien</span>
            </div>
            {f.dossiers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center text-sm text-slate-500">
                Ce garage n&apos;a encore créé aucun dossier.
              </div>
            ) : (
              f.dossiers.map((d) => (
                <Dossier key={d.dossier.id} d={d} ouvert={d.dossier.id === ouvertParDefaut} />
              ))
            )}
          </section>
          <TousLesDevis f={f} />
        </div>

        <div className="min-w-0 space-y-6">
          <InfosCompte f={f} />

          <Section
            titre="Support"
            detail={`${f.supports.length} message${f.supports.length > 1 ? "s" : ""}`}
          >
            {f.supports.length === 0 ? (
              <Vide>Aucun message envoyé au support.</Vide>
            ) : (
              <ul className="space-y-3">
                {f.supports.map((m, i) => (
                  <li
                    key={i}
                    className={cn(
                      "rounded-lg border p-3 text-sm",
                      m.traite ? "border-slate-100 bg-slate-50" : "border-accent-200 bg-accent-50/50"
                    )}
                  >
                    <p className="mb-1 flex flex-wrap justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">{m.sujet ?? "Sans sujet"}</span>
                      <span className="text-slate-400">{formatDateTime(m.created_at)}</span>
                    </p>
                    <p className="whitespace-pre-wrap break-words text-slate-700">{m.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section titre="SMS envoyés" detail="Par mois">
            {f.sms.length === 0 ? (
              <Vide>Aucun SMS envoyé.</Vide>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {f.sms.map((s) => (
                  <li key={s.mois} className="flex justify-between py-1.5">
                    <span className="text-slate-600">
                      {new Intl.DateTimeFormat("fr-FR", {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }).format(new Date(`${s.mois}-01T00:00:00Z`))}
                    </span>
                    <span className="font-medium tabular-nums text-ink">{s.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section titre="Notifications reçues" detail="Côté garage">
            {f.notifications.length === 0 ? (
              <Vide>Aucune notification.</Vide>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {f.notifications.map((n) => (
                  <li key={n.id} className="min-w-0">
                    <p className="font-medium text-ink">{n.titre}</p>
                    <p className="break-words text-xs text-slate-600">{n.corps}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatDateTime(n.created_at)}
                      {!n.lu && " · non lue"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section titre="Journal" detail="Événements liés à ce garage">
            {f.journal.length === 0 ? (
              <Vide>Aucun événement.</Vide>
            ) : (
              <ul className="divide-y divide-slate-100">
                {f.journal.map((j, i) => (
                  <li key={i} className="grid grid-cols-[auto_1fr] gap-x-2.5 py-2 text-sm">
                    <span
                      className={cn(
                        "mt-1.5 h-2 w-2 rounded-full",
                        j.niveau === "erreur"
                          ? "bg-red-500"
                          : j.niveau === "succes"
                            ? "bg-green-500"
                            : "bg-slate-300"
                      )}
                    />
                    <div className="min-w-0">
                      <p className={cn("break-words", j.niveau === "erreur" ? "text-red-700" : "text-ink")}>
                        {j.message}
                      </p>
                      <p className="text-xs text-slate-400">
                        <span className="font-mono uppercase">{j.type}</span> ·{" "}
                        {formatDateTime(j.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </main>
    </div>
  );
}
