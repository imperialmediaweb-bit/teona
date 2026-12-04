import { construieste, type ContinutEmail } from "./sablon";
import { mediu } from "@/lib/mediu";

/**
 * Campaniile de e-mail, prin MailerLite.
 *
 * Panoul compune mesajul și îl duce aici: ca **ciornă**, sau, din octombrie
 * 2026, **trimis** de-a dreptul, cerut de asociație („să nu mai intru prin
 * MailerLite"). Trimiterea pleacă tot de pe serverele MailerLite — livrarea,
 * dezabonarea și statisticile rămân ale lor —, panoul doar apasă butonul.
 *
 * Un e-mail plecat spre toată lista nu se mai poate opri, nu se mai poate
 * corecta și nu se mai poate retrage. De aceea trimiterea cere o listă aleasă
 * (fără ea, MailerLite n-ar ști cui) și o bifă de confirmare care scrie
 * câți oameni o primesc — numărul citit chiar atunci din MailerLite.
 *
 * Două lucruri de știut despre MailerLite, aflate pe pielea noastră:
 *
 * 1. Adresa expeditorului trebuie să fie **deja verificată** în contul lor.
 *    Una neverificată face cererea să pice, nu să trimită de la altcineva.
 * 2. Trimiterea propriului HTML (câmpul `content`) e, după documentația lor,
 *    legată de planul Advanced. Sursele se contrazic, iar planurile se
 *    schimbă. Dacă răspunsul vine cu o eroare despre plan, campania se
 *    creează oricum, goală, și se umple din editorul lor.
 */

/**
 * Adresa API-ului. `MAILERLITE_API` o schimbă numai pentru probe, ca
 * `EMAIL_API` la Resend: o probă care apasă „Trimite campania" n-are voie să
 * ajungă la abonații adevărați.
 */
const BAZA =
  process.env.MAILERLITE_API?.replace(/\/+$/, "") ??
  "https://connect.mailerlite.com/api";

export function areCampanii(): boolean {
  return Boolean(process.env.MAILERLITE_API_KEY);
}

type Raspuns = { ok: true; id: string } | { ok: false; mesaj: string };

/**
 * Mesajele MailerLite, în engleză și cu numele câmpurilor, traduse în ce are
 * omul de făcut. Pe 4 decembrie 2026 fundraiserul a primit în panou
 * „emails.0.from: Sender email must be authenticated…” și n-a avut de unde
 * ști că problema era domeniul neautentificat, nu ce scrisese ea.
 */
export function pePeRomaneste(mesaj: string): string {
  const m = mesaj.toLowerCase();
  if (m.includes("authenticated") || m.includes("custom business domain"))
    return "MailerLite nu trimite campanii de pe teona-ariana.ro până nu e autentificat domeniul (câteva rânduri DNS în Cloudflare, o singură dată). Nu e o greșeală în textul tău. Spune-i dezvoltatorului.";
  if (m.includes("must be verified"))
    return "Adresa de expeditor nu e confirmată în MailerLite. Spune-i dezvoltatorului.";
  if (m.includes("subscriber") && m.includes("limit"))
    return "Contul MailerLite a atins limita de abonați a planului.";
  if (m.includes("too many attempts") || m.includes("429"))
    return "MailerLite a cerut o pauză. Încearcă din nou peste un minut.";
  return `MailerLite a răspuns: ${mesaj}`;
}

export async function creeazaCiorna(date: {
  nume: string;
  subiect: string;
  expeditor: string;
  numeExpeditor: string;
  grupuri: string[];
  continut: ContinutEmail;
  /**
   * HTML gata făcut, dacă vine din altă parte.
   *
   * Șabloanele de campanie (`campanie-sabloane.ts`) își construiesc singure
   * mesajul, cu butoanele lor: unul pentru persoane, altul pentru firme.
   * Când sunt date, `continut` rămâne doar ce se vede în numele ciornei.
   */
  html?: string;
  textSimplu?: string;
}): Promise<Raspuns> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return { ok: false, mesaj: "Cheia MailerLite lipsește." };

  const raspuns = await fetch(`${BAZA}/campaigns`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cheie}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      name: date.nume.slice(0, 255),
      type: "regular",
      ...(date.grupuri.length ? { groups: date.grupuri } : {}),
      emails: [
        {
          subject: date.subiect.slice(0, 255),
          from_name: date.numeExpeditor.slice(0, 255),
          from: date.expeditor,
          content: date.html ?? construieste(date.continut),
          /*
            Fără `plain_text`: din decembrie 2026 MailerLite refuză orice
            campanie care îl are („The emails.0 field must be an array”),
            iar asociația n-a putut trimite campania pentru firme pe
            4 decembrie. Varianta text o face MailerLite singur din HTML.
          */
        },
      ],
    }),
  });

  const corp = (await raspuns.json().catch(() => ({}))) as {
    data?: { id?: string | number };
    message?: string;
    errors?: Record<string, string[]>;
  };

  if (!raspuns.ok) {
    // Erorile de validare vin pe câmpuri; le arătăm pe prima, întreagă —
    // „a eșuat" nu ajută pe nimeni să repare nimic.
    const prima = corp.errors ? Object.entries(corp.errors)[0] : undefined;
    const detaliu = prima ? `${prima[0]}: ${prima[1][0]}` : corp.message;
    return {
      ok: false,
      mesaj: detaliu ?? `MailerLite a răspuns ${raspuns.status}.`,
    };
  }

  const id = corp.data?.id;
  if (!id)
    return { ok: false, mesaj: "MailerLite n-a întors identificatorul." };
  return { ok: true, id: String(id) };
}

/**
 * Pornește trimiterea unei campanii deja create, acum.
 *
 * MailerLite o pune în coadă și o expediază de pe serverele lor. Răspunsul
 * bun înseamnă „a intrat în coadă", nu „a ajuns la toți": asta se vede în
 * MailerLite, la statistici.
 */
export async function trimiteCampania(id: string): Promise<Raspuns> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return { ok: false, mesaj: "Cheia MailerLite lipsește." };
  const raspuns = await fetch(
    `${BAZA}/campaigns/${encodeURIComponent(id)}/schedule`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cheie}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ delivery: "instant" }),
    },
  );
  if (raspuns.ok) return { ok: true, id };
  const corp = (await raspuns.json().catch(() => ({}))) as {
    message?: string;
    errors?: Record<string, string[]>;
  };
  const prima = corp.errors ? Object.entries(corp.errors)[0] : undefined;
  return {
    ok: false,
    mesaj:
      (prima ? `${prima[0]}: ${prima[1][0]}` : corp.message) ??
      `MailerLite a răspuns ${raspuns.status}.`,
  };
}

/**
 * Programează o campanie deja creată pe o zi și o oră **ale României**.
 *
 * MailerLite primește ora împreună cu fusul ei (`timezone_id` 325 =
 * Europe/Bucharest, din `/timezones`) și o ține minte în UTC: 09:00 la
 * București, pe 7 decembrie 2026, apare la ei ca 07:00. Proba din 4
 * decembrie 2026 a verificat exact asta pe contul asociației.
 */
export async function programeazaCampania(id: string, data: string, ora: string): Promise<Raspuns> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return { ok: false, mesaj: "Cheia MailerLite lipsește." };
  const [hours, minutes] = ora.split(":");
  const raspuns = await fetch(`${BAZA}/campaigns/${encodeURIComponent(id)}/schedule`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cheie}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ delivery: "scheduled", schedule: { date: data, hours, minutes, timezone_id: 325 } }),
  });
  if (raspuns.ok) return { ok: true, id };
  const corp = (await raspuns.json().catch(() => ({}))) as { message?: string; errors?: Record<string, string[]> };
  const prima = corp.errors ? Object.entries(corp.errors)[0] : undefined;
  return { ok: false, mesaj: (prima ? `${prima[0]}: ${prima[1][0]}` : corp.message) ?? `MailerLite a răspuns ${raspuns.status}.` };
}

/**
 * Grupurile din cont, pentru lista de ales în panou, cu câți abonați activi
 * are fiecare — numărul pe care îl scrie confirmarea de trimitere.
 */
export async function grupuri(): Promise<
  Array<{ id: string; nume: string; activi: number }>
> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return [];

  const raspuns = await fetch(`${BAZA}/groups?limit=100`, {
    headers: { Authorization: `Bearer ${cheie}`, Accept: "application/json" },
  });
  if (!raspuns.ok) return [];

  const corp = (await raspuns.json().catch(() => ({}))) as {
    data?: Array<{ id?: string | number; name?: string; active_count?: number }>;
  };
  return (corp.data ?? [])
    .filter((g) => g.id && g.name)
    .map((g) => ({
      id: String(g.id),
      nume: String(g.name),
      activi: Number(g.active_count ?? 0),
    }));
}

/**
 * Câți abonați activi are tot contul MailerLite, în orice listă sau în
 * niciuna. Pe pagina Abonați stă lângă cifrele celor două liste ale
 * site-ului: o diferență mare înseamnă adrese urcate direct în MailerLite
 * fără listă, la care platforma nu trimite nimic (3 decembrie 2026: 850 în
 * cont, 459 în liste). `null` dacă MailerLite n-a răspuns.
 */
export async function totalInCont(): Promise<number | null> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return null;
  const r = await fetch(`${BAZA}/subscribers?limit=0&filter[status]=active`, {
    headers: { Authorization: `Bearer ${cheie}`, Accept: "application/json" },
  });
  if (!r.ok) return null;
  const corp = (await r.json().catch(() => ({}))) as { total?: number };
  return typeof corp.total === "number" ? corp.total : null;
}

/** O campanie trimisă (sau în curs) din MailerLite, cu cifrele ei. */
export type CampanieTrimisa = {
  id: string;
  nume: string;
  subiect: string | null;
  stare: string;
  liste: string;
  trimisaLa: string | null;
  primite: number;
  deschise: number;
  rataDeschidere: number | null;
  clicuri: number;
  rataClic: number | null;
  dezabonati: number;
  neajunse: number;
  spam: number;
};

/**
 * Campaniile trimise din contul MailerLite, cu cifrele lor, pentru panou
 * (cerut pe 4 decembrie 2026: „să vadă cât s-a deschis, CTR-ul, clicuri”).
 * Cifrele sunt ale MailerLite, citite la deschiderea paginii. Deschiderile
 * nu sunt sigure (iPhone le numără singur, Outlook le ascunde), clicurile
 * sunt un semn mai bun. Lista goală dacă MailerLite nu răspunde.
 */
export async function campaniiTrimise(limita = 15): Promise<CampanieTrimisa[]> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return [];
  const toate: CampanieTrimisa[] = [];
  for (const stare of ["sent", "ready"]) {
    const r = await fetch(`${BAZA}/campaigns?filter[status]=${stare}&limit=${limita}`, {
      headers: { Authorization: `Bearer ${cheie}`, Accept: "application/json" },
    });
    if (!r.ok) continue;
    const corp = (await r.json().catch(() => ({}))) as { data?: Array<Record<string, unknown>> };
    for (const c of corp.data ?? []) {
      const email = (Array.isArray(c.emails) ? c.emails[0] : null) as Record<string, unknown> | null;
      const st = ((c.stats as Record<string, unknown>) ?? (email?.stats as Record<string, unknown>) ?? {}) as Record<string, unknown>;
      const num = (x: unknown) => (typeof x === "number" ? x : Number(x) || 0);
      const rata = (x: unknown) => {
        const v = (x as { float?: number } | null)?.float;
        return typeof v === "number" ? v : null;
      };
      const liste = Array.isArray(c.filter_for_humans)
        ? (c.filter_for_humans as unknown[]).flat().map(String).join(", ")
            .replace(/^In any group:\s*/i, "")
            .replace(/MAILERLITE_GROUP_FIRME/g, "lista firme")
            .replace(/MAILERLITE_GROUP_Fizice/gi, "lista persoane")
        : "";
      toate.push({
        id: String(c.id),
        nume: String(c.name ?? ""),
        subiect: email?.subject ? String(email.subject) : null,
        stare: stare === "sent" ? "trimisă" : c.delivery_schedule === "scheduled" ? "programată" : "se trimite",
        liste,
        trimisaLa: (c.finished_at as string) || (c.scheduled_for as string) || (c.started_at as string) || null,
        primite: num(st.sent),
        deschise: num(st.unique_opens_count ?? st.opens_count),
        rataDeschidere: rata(st.open_rate),
        clicuri: num(st.unique_clicks_count ?? st.clicks_count),
        rataClic: rata(st.click_rate),
        dezabonati: num(st.unsubscribes_count),
        neajunse: num(st.hard_bounces_count) + num(st.soft_bounces_count),
        spam: num(st.spam_count),
      });
    }
  }
  return toate.sort((a, b) => String(b.trimisaLa ?? "").localeCompare(String(a.trimisaLa ?? "")));
}

export type AbonatMailerLite = {
  email: string;
  nume: string | null;
  abonatLa: string | null;
  /** Cum a intrat, după MailerLite: „api” (site-ul), „manual”, „import”, „form”… */
  sursa: string | null;
  /** Câmpurile „company” și „phone” din MailerLite, dacă au fost completate la import. */
  firma?: string | null;
  telefon?: string | null;
};

/**
 * Abonații activi ai unui grup, de la MailerLite.
 *
 * Lista adevărată e acolo; panoul o arată ca să nu deschidă nimeni
 * MailerLite doar ca să vadă cine e abonat. Pe 4 noiembrie 2026 pagina
 * scria sus „4 abonați” și jos „nicio abonare”: site-ul știa numai de
 * abonările făcute prin el, de atunci încolo, iar cei patru erau de
 * dinainte. Se citesc pagină cu pagină (cursor), cel mult `maxim`.
 */
export async function abonatiiGrupului(
  grup: string,
  maxim = 2000,
): Promise<AbonatMailerLite[]> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie || !grup) return [];
  const toti: AbonatMailerLite[] = [];
  let cursor: string | null = null;
  for (let pagina = 0; pagina < 20 && toti.length < maxim; pagina++) {
    const q = new URLSearchParams({ "filter[status]": "active", limit: "250" });
    if (cursor) q.set("cursor", cursor);
    const raspuns = await fetch(`${BAZA}/groups/${encodeURIComponent(grup)}/subscribers?${q}`, {
      headers: { Authorization: `Bearer ${cheie}`, Accept: "application/json" },
    });
    if (!raspuns.ok) throw new Error(`MailerLite ${raspuns.status}`);
    const corp = (await raspuns.json().catch(() => ({}))) as {
      data?: Array<{
        email?: string;
        status?: string;
        source?: string;
        subscribed_at?: string | null;
        fields?: { name?: string | null; last_name?: string | null; company?: string | null; phone?: string | null };
      }>;
      meta?: { next_cursor?: string | null };
    };
    for (const a of corp.data ?? []) {
      if (!a.email || (a.status && a.status !== "active")) continue;
      const nume = [a.fields?.name, a.fields?.last_name].filter(Boolean).join(" ").trim();
      toti.push({
        email: a.email.toLowerCase(),
        nume: nume || null,
        abonatLa: a.subscribed_at ?? null,
        sursa: a.source ?? null,
        firma: a.fields?.company?.trim() || null,
        telefon: a.fields?.phone?.trim() || null,
      });
    }
    cursor = corp.meta?.next_cursor ?? null;
    if (!cursor || !(corp.data ?? []).length) break;
  }
  return toti;
}
