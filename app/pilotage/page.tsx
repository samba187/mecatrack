import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CircleCheck,
  Hourglass,
  Inbox,
  RefreshCw,
  UserRoundX,
} from "lucide-react";
import { donneesPilotage, jetonPilotage, type Pilotage } from "@/lib/admin";
import { cn, formatDate, formatDateTime, formatEuros } from "@/lib/utils";
import { BoutonRelance } from "@/components/pilotage/BoutonRelance";
import { ComposerMessage } from "@/components/pilotage/ComposerMessage";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Pilotage",
  robots: { index: false, follow: false },
};

const PLANS: Record<string, { libelle: string; classe: string }> = {
  trial: { libelle: "Essai", classe: "bg-amber-50 text-amber-700 ring-amber-200" },
  atelier: {
    libelle: "Atelier",
    classe: "bg-primary-50 text-primary-700 ring-primary-200",
  },
  pro: { libelle: "Pro", classe: "bg-accent-500 text-white ring-accent-500" },
  expired: { libelle: "Expiré", classe: "bg-slate-100 text-slate-500 ring-slate-200" },
};

const PRIX = { atelier: 34, pro: 59 };

function taux(n: number, sur: number): string {
  if (sur === 0) return "—";
  return `${Math.round((n / sur) * 100)} %`;
}

/* ── Briques ─────────────────────────────────────────────────────────── */

function Section({
  id,
  titre,
  detail,
  action,
  className,
  children,
}: {
  id?: string;
  titre: string;
  detail?: React.ReactNode;
  action?: React.ReactNode;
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
        {action}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function LienGarage({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={`/pilotage/garage/${id}`}
      className={cn(
        "text-ink underline decoration-slate-300 underline-offset-2 transition hover:text-accent-700 hover:decoration-accent-400",
        className
      )}
    >
      {children}
    </Link>
  );
}

function Vide({ children }: { children: React.ReactNode }) {
  return <p className="py-2 text-sm text-slate-400">{children}</p>;
}

function Plan({ plan }: { plan: string }) {
  const p = PLANS[plan] ?? { libelle: plan, classe: "bg-slate-100 text-slate-600 ring-slate-200" };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
        p.classe
      )}
    >
      {p.libelle}
    </span>
  );
}

function ChiffreTete({
  libelle,
  valeur,
  detail,
  accent,
}: {
  libelle: string;
  valeur: string;
  detail?: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5">
      <p className="text-xs font-medium uppercase tracking-wider text-primary-300">
        {libelle}
      </p>
      <p
        className={cn(
          "mt-1.5 font-display text-3xl font-bold tabular-nums tracking-tight",
          accent ? "text-accent-400" : "text-white"
        )}
      >
        {valeur}
      </p>
      {detail && (
        <p className="mt-1 truncate text-xs text-primary-300">{detail}</p>
      )}
    </div>
  );
}

/* ── Blocs ───────────────────────────────────────────────────────────── */

function ATraiter({ d }: { d: Pilotage }) {
  const urgents = d.essaisBientot.filter((e) => e.jours <= 2).length;
  const items = [
    {
      n: d.supportNonTraite,
      libelle: d.supportNonTraite > 1 ? "messages de support" : "message de support",
      ancre: "#support",
      icone: Inbox,
    },
    {
      n: urgents,
      libelle: urgents > 1 ? "essais finissent sous 48 h" : "essai finit sous 48 h",
      ancre: "#essais",
      icone: Hourglass,
    },
    {
      n: d.garagesSansDossier.length,
      libelle:
        d.garagesSansDossier.length > 1
          ? "inscrits sans dossier à relancer"
          : "inscrit sans dossier à relancer",
      ancre: "#sans-dossier",
      icone: UserRoundX,
    },
  ].filter((i) => i.n > 0);

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
        <CircleCheck className="h-4 w-4 shrink-0" />
        Rien à traiter pour l&apos;instant.
      </div>
    );
  }

  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {items.map(({ n, libelle, ancre, icone: Icone }) => (
        <a
          key={ancre}
          href={ancre}
          className="group flex items-center gap-3 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 transition hover:border-accent-300 hover:bg-accent-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-500 text-white">
            <Icone className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1 text-sm leading-tight text-accent-900">
            <span className="block font-display text-xl font-bold tabular-nums">
              {n}
            </span>
            {libelle}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-accent-600 transition group-hover:translate-x-0.5" />
        </a>
      ))}
    </div>
  );
}

function Tunnel({ d }: { d: Pilotage }) {
  const payants = d.atelier + d.pro;
  const etapes = [
    { libelle: "Visites", valeur: d.visitesTotal, sous: "pages vues" },
    { libelle: "Comptes", valeur: d.garages, sous: "garages inscrits" },
    { libelle: "Actifs", valeur: d.actives, sous: "≥ 1 dossier créé" },
    { libelle: "Payants", valeur: payants, sous: "Atelier ou Pro" },
  ];
  const max = Math.max(1, d.garages);

  return (
    <Section
      titre="Tunnel de conversion"
      detail="Depuis le lancement"
      className="lg:col-span-2"
    >
      <ol className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {etapes.map((e, i) => {
          const prec = i > 0 ? etapes[i - 1].valeur : null;
          // Les visites ne sont pas des comptes : la barre ne compare que
          // les étapes « garage » entre elles.
          const largeur = i === 0 ? 100 : Math.round((e.valeur / max) * 100);
          return (
            <li key={e.libelle} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {e.libelle}
                </span>
                {prec !== null && (
                  <span
                    className="font-mono text-[11px] text-slate-400"
                    title={`Taux depuis « ${etapes[i - 1].libelle} »`}
                  >
                    {taux(e.valeur, prec)}
                  </span>
                )}
              </div>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums tracking-tight text-ink">
                {e.valeur}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cn(
                    "h-full rounded-full",
                    i === 0
                      ? "bg-primary-200"
                      : i === etapes.length - 1
                        ? "bg-accent-500"
                        : "bg-primary-600"
                  )}
                  style={{ width: `${Math.max(largeur, e.valeur > 0 ? 3 : 0)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-400">{e.sous}</p>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="font-semibold text-ink">{d.nouveauxSemaine}</span>{" "}
        inscription{d.nouveauxSemaine > 1 ? "s" : ""} sur 7 jours ·{" "}
        <span className="font-semibold text-ink">{d.nouveauxMois}</span> sur 30
        jours · <span className="font-semibold text-ink">{d.expires}</span>{" "}
        expiré{d.expires > 1 ? "s" : ""}
      </p>
    </Section>
  );
}

function Visites({ d }: { d: Pilotage }) {
  const max = Math.max(1, ...d.visitesParJour.map((v) => v.vues));
  const jourCourt = new Intl.DateTimeFormat("fr-FR", {
    weekday: "narrow",
    timeZone: "UTC",
  });
  return (
    <Section
      titre="Visites du site"
      detail={
        <>
          <span className="font-semibold text-ink">{d.visites7j}</span> sur 7 j
        </>
      }
    >
      <div
        className="flex h-32 items-stretch gap-1"
        role="img"
        aria-label={`Visites des 14 derniers jours, ${d.visitesAujourdhui} aujourd'hui`}
      >
        {d.visitesParJour.map((v, i) => {
          const dernier = i === d.visitesParJour.length - 1;
          const h = Math.round((v.vues / max) * 100);
          return (
            <div
              key={v.jour}
              className="flex min-w-0 flex-1 flex-col items-center gap-1"
              title={`${formatDate(v.jour)} : ${v.vues} vue${v.vues > 1 ? "s" : ""}`}
            >
              <div className="flex w-full flex-1 flex-col items-center justify-end gap-0.5">
                {dernier && (
                  <span className="font-mono text-[10px] font-semibold leading-none text-accent-600">
                    {v.vues}
                  </span>
                )}
                <div
                  className={cn(
                    "w-full max-w-[18px] rounded-t-[3px]",
                    dernier
                      ? "bg-accent-500"
                      : i >= d.visitesParJour.length - 7
                        ? "bg-primary-500"
                        : "bg-primary-200"
                  )}
                  style={{ height: `${Math.max(h, v.vues > 0 ? 4 : 1)}%` }}
                />
              </div>
              <span
                className={cn(
                  "text-[10px] uppercase",
                  dernier ? "font-semibold text-accent-600" : "text-slate-400"
                )}
              >
                {jourCourt.format(new Date(v.jour))}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        14 derniers jours · {d.visitesTotal} vues au total
      </p>
    </Section>
  );
}

function Revenus({ d }: { d: Pilotage }) {
  const s = d.stripe;
  const mrrAtelier = d.atelier * PRIX.atelier;
  const mrrPro = d.pro * PRIX.pro;
  const partAtelier = d.mrr > 0 ? (mrrAtelier / d.mrr) * 100 : 0;

  return (
    <Section
      id="revenus"
      titre="Revenus"
      detail={
        s.mode && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              s.mode === "LIVE"
                ? "bg-green-100 text-green-700"
                : "bg-amber-100 text-amber-700"
            )}
          >
            Stripe {s.mode}
          </span>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Répartition du MRR estimé
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">
              {formatEuros(d.mrr)}
              <span className="text-sm font-medium text-slate-400"> /mois</span>
            </p>
            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
              <div className="bg-primary-600" style={{ width: `${partAtelier}%` }} />
              <div className="bg-accent-500" style={{ width: `${d.mrr > 0 ? 100 - partAtelier : 0}%` }} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-primary-600" /> Atelier
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                  {d.atelier} × {PRIX.atelier} € = {formatEuros(mrrAtelier)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <span className="h-2 w-2 rounded-full bg-accent-500" /> Pro
                </dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                  {d.pro} × {PRIX.pro} € = {formatEuros(mrrPro)}
                </dd>
              </div>
            </dl>
          </div>

          {s.configure && !s.erreur && s.renouvellements.length > 0 && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Prochains renouvellements
              </p>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {s.renouvellements.slice(0, 4).map((r, i) => (
                  <li key={i} className="flex justify-between gap-3 py-1.5">
                    <span className="text-slate-600">{formatDate(r.date)}</span>
                    <span className="font-mono tabular-nums text-ink">
                      {formatEuros(r.montant)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Derniers paiements Stripe
          </p>
          {!s.configure ? (
            <Vide>Stripe n&apos;est pas encore configuré.</Vide>
          ) : s.erreur ? (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              Stripe ne répond pas : {s.erreur}
            </p>
          ) : s.paiements.length === 0 ? (
            <Vide>Aucun paiement pour l&apos;instant.</Vide>
          ) : (
            <div className="mt-1 overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-slate-100">
                  {s.paiements.map((p, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                        {formatDate(p.date)}
                      </td>
                      <td className="max-w-[14rem] truncate py-2 pr-3 text-slate-700">
                        {p.client}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-right font-mono tabular-nums font-medium text-ink">
                        {formatEuros(p.montant)}
                      </td>
                      <td className="py-2 text-right">
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-[11px] font-semibold",
                            p.statut === "paid"
                              ? "bg-green-50 text-green-700"
                              : p.statut === "open"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-500"
                          )}
                        >
                          {p.statut === "paid" ? "payé" : p.statut === "open" ? "en attente" : p.statut}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {s.mode === "TEST" && (
            <p className="mt-3 text-xs text-amber-700">
              Mode TEST : ces montants sont fictifs.
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}

function Comptes({ d }: { d: Pilotage }) {
  return (
    <Section
      titre="Comptes garages"
      detail={`${d.garages} compte${d.garages > 1 ? "s" : ""} · cliquez un nom pour tout voir`}
    >
      {d.derniersComptes.length === 0 ? (
        <Vide>Aucun compte pour l&apos;instant.</Vide>
      ) : (
        <ul className="-my-1 divide-y divide-slate-100">
          {d.derniersComptes.slice(0, 12).map((g) => {
            const jours = g.finEssai
              ? Math.ceil((new Date(g.finEssai).getTime() - Date.now()) / 86400000)
              : null;
            return (
              <li
                key={g.id}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <LienGarage id={g.id} className="font-medium">
                      {g.nom}
                    </LienGarage>
                    <Plan plan={g.plan} />
                    {g.plan === "trial" && jours !== null && jours > 0 && (
                      <span
                        className={cn(
                          "font-mono text-[11px] font-medium",
                          jours <= 2 ? "text-red-600" : "text-slate-400"
                        )}
                      >
                        J-{jours}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-slate-500">
                    {g.email ?? "—"}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-medium",
                        g.dossiers > 0 ? "text-green-700" : "text-slate-400"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          g.dossiers > 0 ? "bg-green-500" : "bg-slate-300"
                        )}
                      />
                      {g.dossiers} dossier{g.dossiers > 1 ? "s" : ""}
                    </span>
                    <span>inscrit le {formatDate(g.cree)}</span>
                  </p>
                </div>
                {g.email && (
                  <div className="sm:w-72 sm:shrink-0 sm:text-right">
                    <ComposerMessage
                      garageId={g.id}
                      sujetDefaut={
                        g.dossiers > 0
                          ? "Fiavo — suivi de votre prise en main"
                          : "Fiavo — n'oubliez pas de créer votre premier dossier"
                      }
                      messageDefaut={
                        g.dossiers > 0
                          ? `Bonjour,\n\nCeci est une notification automatique Fiavo.\n\nNous constatons que des dossiers ont été créés sur votre espace. L'équipe reste disponible en cas de question ou de besoin d'aide pour la suite.\n\nL'équipe Fiavo`
                          : `Bonjour,\n\nCeci est une notification automatique Fiavo.\n\nVotre compte a été créé mais aucun dossier n'a encore été enregistré. Nous vous invitons à créer votre premier dossier pour profiter du suivi de réparation en temps réel.\n\nL'équipe Fiavo`
                      }
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {d.derniersComptes.length > 12 && (
        <details className="group mt-2 border-t border-slate-100 pt-2">
          <summary className="cursor-pointer list-none text-xs font-semibold text-primary-600 hover:text-primary-800">
            <span className="group-open:hidden">
              Voir les {d.derniersComptes.length - 12} autres comptes
            </span>
            <span className="hidden group-open:inline">Masquer</span>
          </summary>
          <ul className="mt-1 divide-y divide-slate-100">
            {d.derniersComptes.slice(12).map((g) => (
              <li
                key={g.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <LienGarage id={g.id} className="truncate font-medium">
                    {g.nom}
                  </LienGarage>
                  <Plan plan={g.plan} />
                </span>
                <span className="text-xs text-slate-400">
                  {g.dossiers} dossier{g.dossiers > 1 ? "s" : ""} · inscrit le{" "}
                  {formatDate(g.cree)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}

function EssaisBientot({ d }: { d: Pilotage }) {
  return (
    <Section id="essais" titre="Essais qui finissent" detail="Sous 5 jours">
      {d.essaisBientot.length === 0 ? (
        <Vide>Aucun essai ne se termine dans les 5 jours.</Vide>
      ) : (
        <ul className="-my-1 divide-y divide-slate-100">
          {d.essaisBientot.map((e, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <LienGarage id={e.id} className="block truncate font-medium">
                  {e.nom}
                </LienGarage>
                {e.email && (
                  <span className="block truncate text-xs text-slate-400">{e.email}</span>
                )}
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 font-mono text-xs font-semibold",
                  e.jours <= 2 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                )}
              >
                J-{e.jours}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function SansDossier({ d }: { d: Pilotage }) {
  return (
    <Section
      id="sans-dossier"
      titre="Inscrits sans dossier"
      detail="Rappel envoyé seulement si vous cliquez"
    >
      {d.garagesSansDossier.length === 0 ? (
        <Vide>Tous les inscrits ont créé un dossier ou ont déjà été relancés.</Vide>
      ) : (
        <ul className="-my-1 divide-y divide-slate-100">
          {d.garagesSansDossier.map((g) => (
            <li key={g.id} className="flex flex-col gap-2 py-2.5 text-sm">
              <span className="min-w-0">
                <LienGarage id={g.id} className="block truncate font-medium">
                  {g.nom}
                </LienGarage>
                <span className="block truncate text-xs text-slate-400">
                  {g.email} · inscrit le {formatDate(g.cree)}
                </span>
              </span>
              <BoutonRelance garageId={g.id} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Support({ d }: { d: Pilotage }) {
  return (
    <Section
      id="support"
      titre="Messages de support"
      detail={
        d.supportNonTraite > 0 ? (
          <span className="font-semibold text-accent-700">
            {d.supportNonTraite} à traiter
          </span>
        ) : (
          `${d.supportTotal} au total`
        )
      }
    >
      {d.messagesSupport.length === 0 ? (
        <Vide>Aucun message reçu.</Vide>
      ) : (
        <ul className="space-y-3">
          {d.messagesSupport.map((m, i) => (
            <li
              key={i}
              className={cn(
                "rounded-lg border p-3",
                m.traite
                  ? "border-slate-100 bg-slate-50"
                  : "border-accent-200 bg-accent-50/50"
              )}
            >
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
                  {!m.traite && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-accent-500" title="Non traité" />
                  )}
                  <span className="truncate">
                    {m.email ?? "—"}
                    {m.sujet && (
                      <span className="font-normal text-slate-500"> · {m.sujet}</span>
                    )}
                  </span>
                </span>
                <span className="text-xs text-slate-400">
                  {formatDateTime(m.created_at)}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
                {m.message}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Journal({ d }: { d: Pilotage }) {
  const erreurs = d.journal.filter((j) => j.niveau === "erreur").length;
  const ligne = (j: Pilotage["journal"][number], i: number) => (
    <li key={i} className="grid grid-cols-[auto_1fr] gap-x-3 py-2.5 text-sm">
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
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-400">
          <span className="font-mono uppercase tracking-wide">{j.type}</span>
          {j.garage && <span>{j.garage}</span>}
          <span>{formatDateTime(j.created_at)}</span>
        </p>
      </div>
    </li>
  );
  const visibles = d.journal.slice(0, 12);
  const suite = d.journal.slice(12);

  return (
    <Section
      titre="Journal"
      detail={
        erreurs > 0 ? (
          <span className="font-semibold text-red-600">
            {erreurs} erreur{erreurs > 1 ? "s" : ""} récente{erreurs > 1 ? "s" : ""}
          </span>
        ) : (
          "Inscriptions, paiements, erreurs"
        )
      }
    >
      {d.journal.length === 0 ? (
        <Vide>Aucun événement pour l&apos;instant.</Vide>
      ) : (
        <>
          <ul className="-my-1 divide-y divide-slate-100">{visibles.map(ligne)}</ul>
          {suite.length > 0 && (
            <details className="group mt-2 border-t border-slate-100 pt-2">
              <summary className="cursor-pointer list-none text-xs font-semibold text-primary-600 hover:text-primary-800">
                <span className="group-open:hidden">
                  Voir les {suite.length} événements plus anciens
                </span>
                <span className="hidden group-open:inline">Masquer</span>
              </summary>
              <ul className="divide-y divide-slate-100">{suite.map(ligne)}</ul>
            </details>
          )}
        </>
      )}
    </Section>
  );
}

/* ── Page ────────────────────────────────────────────────────────────── */

export default async function PagePilotage() {
  const jeton = jetonPilotage();
  const cookie = cookies().get("fiavo_pilo")?.value;
  if (!jeton || cookie !== jeton) notFound();

  const d = await donneesPilotage();
  const payants = d.atelier + d.pro;
  const revenuStripe =
    d.stripe.configure && !d.stripe.erreur && d.stripe.mode === "LIVE";
  const maintenant = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  }).format(new Date());

  return (
    <div className="min-h-screen bg-surface">
      <header className="bg-asphalt-950 text-white">
        <div className="mx-auto max-w-6xl px-4 pb-6 pt-6 sm:pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent-400">
                Fiavo · vue fondateur
              </p>
              <h1 className="mt-1 font-display text-3xl font-bold tracking-tight">
                Pilotage
              </h1>
              <p className="mt-1 text-sm first-letter:uppercase text-primary-300">
                {maintenant}
              </p>
            </div>
            <a
              href="/pilotage"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-sm font-medium text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
            >
              <RefreshCw className="h-4 w-4" />
              Actualiser
            </a>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ChiffreTete
              libelle={revenuStripe ? "Revenu réel / mois" : "MRR estimé"}
              valeur={formatEuros(revenuStripe ? d.stripe.revenuReel : d.mrr)}
              detail={
                revenuStripe
                  ? `${d.stripe.abonnementsActifs} abonnement${d.stripe.abonnementsActifs > 1 ? "s" : ""} Stripe`
                  : "D'après les formules en base"
              }
              accent
            />
            <ChiffreTete
              libelle="Abonnés payants"
              valeur={String(payants)}
              detail={`${d.atelier} Atelier · ${d.pro} Pro`}
            />
            <ChiffreTete
              libelle="Essais en cours"
              valeur={String(d.essaisEnCours)}
              detail={
                d.essaisBientot.length > 0
                  ? `${d.essaisBientot.length} finissent sous 5 j`
                  : "Aucun ne finit sous 5 j"
              }
            />
            <ChiffreTete
              libelle="Visites aujourd'hui"
              valeur={String(d.visitesAujourdhui)}
              detail={`${d.visites7j} sur 7 jours`}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <ATraiter d={d} />

        <div className="grid gap-6 lg:grid-cols-3">
          <Tunnel d={d} />
          <Visites d={d} />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Comptes d={d} />
            <Support d={d} />
          </div>
          <div className="space-y-6">
            <EssaisBientot d={d} />
            <SansDossier d={d} />
            <Section titre="SMS envoyés" detail="Ce mois-ci">
              <p className="font-display text-3xl font-bold tabular-nums tracking-tight text-ink">
                {d.smsMois}
              </p>
            </Section>
          </div>
        </div>

        <Revenus d={d} />
        <Journal d={d} />

        <p className="pb-4 text-center text-xs text-slate-400">
          Vue privée · données lues à l&apos;ouverture de la page
        </p>
      </main>
    </div>
  );
}
