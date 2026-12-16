import "server-only";
import { createHash } from "crypto";
import { DEMO_MODE } from "./config";
import { demoDb } from "./demo/store";
import { stripe, stripeConfigure } from "./stripe";
import { supabaseAdmin } from "./supabase/server";
import type {
  Devis,
  Dossier,
  Garage,
  HistoriqueStatut,
  Message,
  Notification,
  Photo,
} from "./types";

const PRIX = { atelier: 34, pro: 59 } as const;

/** Jeton de session admin dérivé du mot de passe (jamais le mot de passe en clair). */
export function jetonPilotage(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return null;
  return createHash("sha256").update(`${pw}::fiavo-pilotage`).digest("hex");
}

function moisCourant(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export type NiveauJournal = "info" | "succes" | "erreur";

/**
 * Enregistre un événement dans le journal de pilotage (inscriptions, paiements,
 * abonnements, erreurs…). Best-effort : ne lève jamais, ne bloque jamais le
 * flux appelant même si la table n'existe pas encore.
 */
export async function journaliser(entree: {
  type: string;
  message: string;
  niveau?: NiveauJournal;
  garage?: string | null;
}): Promise<void> {
  // DEMO_MODE et non estDemo() : le journal est une donnée d'exploitation, pas
  // une sortie visible par un visiteur de la démo. Un cookie mt_demo qui traîne
  // ne doit pas faire disparaître les événements du pilotage.
  if (DEMO_MODE) {
    console.log(`[journal:${entree.type}] ${entree.message}`);
    return;
  }
  try {
    await supabaseAdmin().from("journal").insert({
      niveau: entree.niveau ?? "info",
      type: entree.type,
      message: entree.message,
      garage: entree.garage ?? null,
    });
  } catch (e) {
    console.error("journal insert échoué", e);
  }
}

export interface Pilotage {
  garages: number;
  essaisEnCours: number;
  atelier: number;
  pro: number;
  expires: number;
  mrr: number;
  nouveauxSemaine: number;
  nouveauxMois: number;
  visitesAujourdhui: number;
  visites7j: number;
  visitesTotal: number;
  /** Vues par jour sur les 14 derniers jours, du plus ancien au plus récent. */
  visitesParJour: { jour: string; vues: number }[];
  /** Comptes ayant créé au moins un dossier. */
  actives: number;
  essaisBientot: { id: string; nom: string; email: string | null; jours: number }[];
  smsMois: number;
  supportTotal: number;
  supportNonTraite: number;
  messagesSupport: {
    email: string | null;
    sujet: string | null;
    message: string;
    created_at: string;
    traite: boolean;
  }[];
  derniersComptes: {
    id: string;
    nom: string;
    email: string | null;
    plan: string;
    cree: string;
    finEssai: string | null;
    dossiers: number;
  }[];
  garagesSansDossier: {
    id: string;
    nom: string;
    email: string;
    cree: string;
  }[];
  journal: {
    niveau: NiveauJournal;
    type: string;
    message: string;
    garage: string | null;
    created_at: string;
  }[];
  stripe: {
    configure: boolean;
    mode: "TEST" | "LIVE" | null;
    abonnementsActifs: number;
    revenuReel: number;
    paiements: {
      date: string;
      montant: number;
      statut: string;
      client: string;
    }[];
    renouvellements: { client: string; date: string; montant: number }[];
    erreur: string | null;
  };
}

export async function donneesPilotage(): Promise<Pilotage> {
  const mois = moisCourant();
  let garages: (Garage & { relance_dossier_envoyee?: boolean })[];
  let smsMois = 0;
  let supportTotal = 0;
  let supportNonTraite = 0;

  let journal: Pilotage["journal"] = [];
  let messagesSupport: Pilotage["messagesSupport"] = [];
  const dossiersParGarage = new Map<string, number>();
  let visitesAujourdhui = 0;
  let visites7j = 0;
  let visitesTotal = 0;
  let lignesVisites: { jour: string; vues: number }[] = [];

  // Le pilotage lit TOUJOURS la vraie base dès que Supabase est configuré. On
  // teste DEMO_MODE (absence de Supabase, en local/build) et non estDemo() :
  // ce dernier dépend du cookie mt_demo, qu'un simple passage par « Explorer la
  // démo » laisse traîner et qui polluerait le pilotage avec des données bidon.
  if (DEMO_MODE) {
    const db = await demoDb();
    garages = [db.garage];
    smsMois = db.smsParMois[mois] ?? 0;
    dossiersParGarage.set(
      db.garage.id,
      db.dossiers.filter((d) => d.garage_id === db.garage.id).length
    );
    visitesAujourdhui = 12;
    visites7j = 43;
    visitesTotal = 128;
    supportTotal = 1;
    supportNonTraite = 1;
    lignesVisites = [3, 5, 2, 8, 6, 4, 9, 7, 5, 11, 6, 8, 10, 12].map(
      (vues, i) => ({
        jour: new Date(Date.now() - (13 - i) * 86400000)
          .toISOString()
          .slice(0, 10),
        vues,
      })
    );
    messagesSupport = [
      {
        email: "contact@garage-lemoine.fr",
        sujet: "Question",
        message: "Exemple de message de support (démo).",
        created_at: new Date().toISOString(),
        traite: false,
      },
    ];
    journal = [
      {
        niveau: "succes",
        type: "inscription",
        message: "Exemple : nouveau garage inscrit (démo)",
        garage: "Garage Lemoine",
        created_at: new Date().toISOString(),
      },
    ];
  } else {
    const admin = supabaseAdmin();
    const [gRes, sRes, stRes, sntRes, jRes, msgRes] = await Promise.all([
      admin.from("garages").select("*"),
      admin.from("sms_usage").select("count").eq("mois", mois),
      admin.from("support_messages").select("id", { count: "exact", head: true }),
      admin
        .from("support_messages")
        .select("id", { count: "exact", head: true })
        .eq("traite", false),
      admin
        .from("journal")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
      admin
        .from("support_messages")
        .select("email, sujet, message, created_at, traite")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);
    garages = (gRes.data ?? []) as (Garage & {
      relance_dossier_envoyee?: boolean;
    })[];
    smsMois = (sRes.data ?? []).reduce(
      (s, r) => s + ((r.count as number | undefined) ?? 0),
      0
    );
    supportTotal = stRes.count ?? 0;
    supportNonTraite = sntRes.count ?? 0;
    journal = (jRes.data ?? []) as Pilotage["journal"];
    messagesSupport = (msgRes.data ?? []) as Pilotage["messagesSupport"];

    const { data: dossiers } = await admin
      .from("dossiers")
      .select("garage_id");
    for (const d of (dossiers ?? []) as { garage_id: string }[]) {
      dossiersParGarage.set(
        d.garage_id,
        (dossiersParGarage.get(d.garage_id) ?? 0) + 1
      );
    }

    const aujourdhui = new Date().toISOString().slice(0, 10);
    const il7 = new Date(Date.now() - 6 * 86400000)
      .toISOString()
      .slice(0, 10);
    const [vTout, vAuj] = await Promise.all([
      admin.from("visites").select("jour, vues"),
      admin.from("visites").select("vues").eq("jour", aujourdhui).maybeSingle(),
    ]);
    const lignes = (vTout.data ?? []) as { jour: string; vues: number }[];
    lignesVisites = lignes;
    visitesTotal = lignes.reduce((s, r) => s + (r.vues ?? 0), 0);
    visites7j = lignes
      .filter((r) => r.jour >= il7)
      .reduce((s, r) => s + (r.vues ?? 0), 0);
    visitesAujourdhui = (vAuj.data?.vues as number | undefined) ?? 0;
  }

  const now = Date.now();
  const jour = 86400000;
  let essaisEnCours = 0;
  let atelier = 0;
  let pro = 0;
  let expires = 0;
  let nouveauxSemaine = 0;
  let nouveauxMois = 0;
  const essaisBientot: Pilotage["essaisBientot"] = [];
  const garagesSansDossier: Pilotage["garagesSansDossier"] = [];

  for (const g of garages) {
    if (g.plan === "atelier") atelier++;
    else if (g.plan === "pro") pro++;
    else if (g.plan === "trial") {
      const fin = g.trial_ends_at ? new Date(g.trial_ends_at).getTime() : 0;
      if (fin > now) {
        essaisEnCours++;
        const jours = Math.ceil((fin - now) / jour);
        if (jours <= 5) essaisBientot.push({ id: g.id, nom: g.nom, email: g.email, jours });
      } else expires++;
    } else expires++;

    const cree = new Date(g.created_at).getTime();
    if (now - cree < 7 * jour) nouveauxSemaine++;
    if (now - cree < 30 * jour) nouveauxMois++;

    // Inscrit depuis plus de 24h, aucun dossier créé, jamais relancé : à
    // proposer pour un rappel manuel (jamais envoyé automatiquement).
    if (
      g.plan !== "expired" &&
      g.email &&
      !g.relance_dossier_envoyee &&
      now - cree >= jour &&
      (dossiersParGarage.get(g.id) ?? 0) === 0
    ) {
      garagesSansDossier.push({ id: g.id, nom: g.nom, email: g.email, cree: g.created_at });
    }
  }
  essaisBientot.sort((a, b) => a.jours - b.jours);
  garagesSansDossier.sort(
    (a, b) => new Date(a.cree).getTime() - new Date(b.cree).getTime()
  );

  const vuesParJour = new Map<string, number>();
  for (const l of lignesVisites)
    vuesParJour.set(l.jour, (vuesParJour.get(l.jour) ?? 0) + (l.vues ?? 0));
  const visitesParJour = Array.from({ length: 14 }, (_, i) => {
    const j = new Date(now - (13 - i) * jour).toISOString().slice(0, 10);
    return { jour: j, vues: vuesParJour.get(j) ?? 0 };
  });
  const actives = garages.filter(
    (g) => (dossiersParGarage.get(g.id) ?? 0) > 0
  ).length;

  const derniersComptes = [...garages]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .map((g) => ({
      id: g.id,
      nom: g.nom,
      email: g.email,
      plan: g.plan,
      cree: g.created_at,
      finEssai: g.trial_ends_at,
      dossiers: dossiersParGarage.get(g.id) ?? 0,
    }));

  // ── Stripe : abonnements actifs + paiements réels ──────────────────────
  const sk = process.env.STRIPE_SECRET_KEY ?? "";
  const stripeInfo: Pilotage["stripe"] = {
    configure: stripeConfigure(),
    mode: sk.startsWith("sk_live") ? "LIVE" : sk.startsWith("sk_test") ? "TEST" : null,
    abonnementsActifs: 0,
    revenuReel: 0,
    paiements: [],
    renouvellements: [],
    erreur: null,
  };
  if (stripeConfigure() && !DEMO_MODE) {
    try {
      const s = stripe();
      const subs = await s.subscriptions.list({ status: "active", limit: 100 });
      stripeInfo.abonnementsActifs = subs.data.length;
      for (const sub of subs.data) {
        const item = sub.items.data[0];
        const montant = (item?.price.unit_amount ?? 0) / 100;
        stripeInfo.revenuReel += montant;
        // La fin de période a migré de la subscription vers l'item selon la
        // version d'API : on lit l'un ou l'autre.
        const fin =
          (item as unknown as { current_period_end?: number })
            ?.current_period_end ??
          (sub as unknown as { current_period_end?: number })
            .current_period_end ??
          0;
        stripeInfo.renouvellements.push({
          client:
            typeof sub.customer === "string" ? sub.customer : sub.customer.id,
          date: new Date(fin * 1000).toISOString(),
          montant,
        });
      }
      stripeInfo.renouvellements.sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
      const inv = await s.invoices.list({ limit: 8 });
      stripeInfo.paiements = inv.data.map((i) => ({
        date: new Date((i.created ?? 0) * 1000).toISOString(),
        montant: (i.amount_paid ?? 0) / 100,
        statut: i.status ?? "—",
        client: i.customer_email ?? (i.customer as string) ?? "—",
      }));
    } catch (e) {
      stripeInfo.erreur = e instanceof Error ? e.message : String(e);
    }
  }

  return {
    garages: garages.length,
    essaisEnCours,
    atelier,
    pro,
    expires,
    mrr: atelier * PRIX.atelier + pro * PRIX.pro,
    nouveauxSemaine,
    nouveauxMois,
    visitesAujourdhui,
    visites7j,
    visitesTotal,
    visitesParJour,
    actives,
    essaisBientot: essaisBientot.slice(0, 8),
    smsMois,
    supportTotal,
    supportNonTraite,
    messagesSupport,
    derniersComptes,
    garagesSansDossier,
    journal,
    stripe: stripeInfo,
  };
}

/* ── Fiche détaillée d'un garage (pilotage) ───────────────────────────── */

export type DevisPilotage = Omit<Devis, "signature_base64">;

export interface DossierPilotage {
  dossier: Dossier;
  photos: Photo[];
  devis: DevisPilotage[];
  messages: Message[];
  historique: HistoriqueStatut[];
}

export interface FicheGarage {
  garage: Garage;
  dossiers: DossierPilotage[];
  supports: {
    sujet: string | null;
    message: string;
    traite: boolean;
    created_at: string;
  }[];
  notifications: Notification[];
  sms: { mois: string; count: number }[];
  journal: Pilotage["journal"];
}

// Pas de signature_base64 : une image par devis signé, inutile ici et lourd.
const COLONNES_DEVIS =
  "id, dossier_id, numero, type, lignes, montant_ht, tva_pct, montant_ttc, description, statut, signature_at, signe_par, facture_numero, facture_at, created_at";

const parDate = (sens: 1 | -1) => (a: { created_at: string }, b: { created_at: string }) =>
  sens * (new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

/**
 * Tout ce qu'un garage a fait sur Fiavo : dossiers, échanges avec ses
 * clients, devis/factures, photos, statuts, support, SMS, journal. Lecture
 * avec la clé service (le fondateur voit tous les garages, hors RLS).
 */
export async function ficheGarage(id: string): Promise<FicheGarage | null> {
  if (DEMO_MODE) {
    const db = await demoDb();
    if (db.garage.id !== id) return null;
    const dossiers = [...db.dossiers]
      .filter((d) => d.garage_id === id)
      .sort(parDate(-1))
      .map((dossier) => ({
        dossier,
        photos: db.photos.filter((p) => p.dossier_id === dossier.id),
        devis: db.devis
          .filter((x) => x.dossier_id === dossier.id)
          .sort(parDate(-1))
          .map((x) => {
            const reste: DevisPilotage & { signature_base64?: string | null } = { ...x };
            delete reste.signature_base64;
            return reste as DevisPilotage;
          }),
        messages: db.messages
          .filter((m) => m.dossier_id === dossier.id)
          .sort(parDate(1)),
        historique: db.historique
          .filter((h) => h.dossier_id === dossier.id)
          .sort(parDate(-1)),
      }));
    return {
      garage: db.garage,
      dossiers,
      supports: [],
      notifications: [...db.notifications].sort(parDate(-1)).slice(0, 30),
      sms: Object.entries(db.smsParMois)
        .map(([mois, count]) => ({ mois, count }))
        .sort((a, b) => b.mois.localeCompare(a.mois)),
      journal: [],
    };
  }

  const admin = supabaseAdmin();
  const { data: garage } = await admin
    .from("garages")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!garage) return null;
  const g = garage as Garage;

  const [dRes, supRes, notifRes, smsRes, jRes] = await Promise.all([
    admin
      .from("dossiers")
      .select("*")
      .eq("garage_id", id)
      .order("created_at", { ascending: false }),
    admin
      .from("support_messages")
      .select("sujet, message, traite, created_at")
      .eq("garage_id", id)
      .order("created_at", { ascending: false }),
    admin
      .from("notifications")
      .select("*")
      .eq("garage_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("sms_usage")
      .select("mois, count")
      .eq("garage_id", id)
      .order("mois", { ascending: false }),
    admin
      .from("journal")
      .select("*")
      .in("garage", [g.nom, g.email].filter(Boolean) as string[])
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const dossiers = (dRes.data ?? []) as Dossier[];
  const ids = dossiers.map((d) => d.id);
  let photos: Photo[] = [];
  let devis: DevisPilotage[] = [];
  let messages: Message[] = [];
  let historique: HistoriqueStatut[] = [];
  if (ids.length > 0) {
    const [pRes, dvRes, mRes, hRes] = await Promise.all([
      admin.from("photos").select("*").in("dossier_id", ids),
      admin
        .from("devis")
        .select(COLONNES_DEVIS)
        .in("dossier_id", ids)
        .order("created_at", { ascending: false }),
      admin
        .from("messages")
        .select("*")
        .in("dossier_id", ids)
        .order("created_at", { ascending: true }),
      admin
        .from("historique_statuts")
        .select("*")
        .in("dossier_id", ids)
        .order("created_at", { ascending: false }),
    ]);
    photos = await signerPhotosAdmin((pRes.data ?? []) as Photo[]);
    devis = (dvRes.data ?? []) as unknown as DevisPilotage[];
    messages = (mRes.data ?? []) as Message[];
    historique = (hRes.data ?? []) as HistoriqueStatut[];
  }

  return {
    garage: g,
    dossiers: dossiers.map((dossier) => ({
      dossier,
      photos: photos.filter((p) => p.dossier_id === dossier.id),
      devis: devis.filter((x) => x.dossier_id === dossier.id),
      messages: messages.filter((m) => m.dossier_id === dossier.id),
      historique: historique.filter((h) => h.dossier_id === dossier.id),
    })),
    supports: (supRes.data ?? []) as FicheGarage["supports"],
    notifications: (notifRes.data ?? []) as Notification[],
    sms: (smsRes.data ?? []) as FicheGarage["sms"],
    journal: (jRes.data ?? []) as Pilotage["journal"],
  };
}

/** Les photos sont dans un bucket privé : URLs signées d'une heure, en un seul appel. */
async function signerPhotosAdmin(photos: Photo[]): Promise<Photo[]> {
  const chemins = photos
    .map((p) => p.url)
    .filter((u) => !u.startsWith("data:") && !u.startsWith("http"));
  if (chemins.length === 0) return photos;
  const { data } = await supabaseAdmin()
    .storage.from("photos")
    .createSignedUrls(chemins, 3600);
  const signees = new Map(
    (data ?? []).map((s) => [s.path, s.signedUrl] as const)
  );
  return photos.map((p) => ({ ...p, url: signees.get(p.url) ?? p.url }));
}
