import { intreaba } from "./baza";
import { esteProba } from "./proba";
import { mediu } from "@/lib/mediu";
import { anuntaAbonarea } from "./email/buletin";
import { notificaPanoul } from "./notificari";

/** De unde a venit abonarea: caseta de newsletter, o donație, contul de donator. */
export type SursaAbonare = "formular" | "donatie" | "cont" | "panou";

export const NUMELE_SURSEI: Record<SursaAbonare, string> = {
  formular: "Formularul de newsletter",
  donatie: "Bifa de la donație",
  cont: "Contul de donator",
  panou: "Adăugat din panou",
};

/** Pentru cei adăugați de mână: cine i-a pus și de unde e acordul lor. */
export type DinPanou = { adaugatDe: string | null; acordNota: string };

/**
 * Lista de buletin informativ, în MailerLite.
 *
 * Regula care decide tot ce e aici: **un om ajunge pe listă numai dacă a
 * bifat el acordul.** O donație nu e acord de marketing. Pe formularul de
 * donație bifa e separată de acordul de prelucrare a datelor și e nebifată
 * din start; funcția asta se cheamă doar pentru cine a bifat-o.
 *
 * Din același motiv nu există nicăieri o funcție care să urce donatorii
 * existenți: ei n-au dat un asemenea acord, deci nu pot fi adăugați
 * retroactiv.
 *
 * Fără `MAILERLITE_API_KEY`, acordul se păstrează oricum în baza de date, iar
 * oamenii se pot urca mai târziu, când cheia există. Nimic nu se pierde.
 */

export function areBuletin(): boolean {
  return Boolean(process.env.MAILERLITE_API_KEY);
}

/**
 * `fetch` spre MailerLite care așteaptă când API-ul spune „prea multe cereri”.
 *
 * MailerLite primește cel mult 120 de cereri pe minut. Încărcarea din panou
 * face două pe adresă (starea, apoi abonarea), deci o listă de 150 se oprea
 * la a 60-a, iar restul ieșea „n-a răspuns” — pe 3 decembrie 2026 asociația
 * a lipit 150 de adrese și au intrat 60. La 429 se așteaptă cât spune
 * antetul (implicit 20 de secunde) și se reîncearcă, de cel mult 5 ori.
 */
async function laMailerLite(adresa: string, optiuni: RequestInit): Promise<Response> {
  for (let incercare = 0; ; incercare++) {
    const r = await fetch(adresa, optiuni);
    if (r.status !== 429 || incercare >= 5) return r;
    const antet =
      r.headers.get("x-ratelimit-retry-after") ?? r.headers.get("retry-after");
    const secunde = Math.min(65, Math.max(1, Number(antet) || 20));
    await new Promise((gata) => setTimeout(gata, secunde * 1000));
  }
}

export async function laBuletin(
  email: string,
  /**
   * În ce listă intră. „firme” pune adresa în lista de firme
   * (`MAILERLITE_GROUP_FIRME`), cea la care pleacă șablonul de campanie
   * pentru firme; o firmă se înscrie singură, din caseta de newsletter.
   */
  lista: "persoane" | "firme" = "persoane",
  nume?: string | null,
  sursa: SursaAbonare = "formular",
  dinPanou?: DinPanou,
): Promise<boolean> {
  // O probă automată nu pune adrese în lista adevărată (vezi `lib/proba.ts`).
  if (await esteProba()) return true;
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return false;

  const grup =
    lista === "firme"
      ? process.env.MAILERLITE_GROUP_FIRME
      : process.env.MAILERLITE_GROUP_ID;

  // Aceeași adresă ca în `email/mailerlite.ts`, ca probele să poată pune un server de mențiune.
  const baza =
    process.env.MAILERLITE_API?.replace(/\/+$/, "") ??
    "https://connect.mailerlite.com/api";
  const raspuns = await laMailerLite(`${baza}/subscribers`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cheie}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      email,
      ...(nume ? { fields: { name: nume } } : {}),
      status: "active",
      ...(grup ? { groups: [grup] } : {}),
    }),
  });

  if (!raspuns.ok) {
    console.error(`[mailerlite] ${raspuns.status} la abonare: ${(await raspuns.text().catch(() => "")).slice(0, 200)}`);
    return false;
  }

  await intreaba(
    "UPDATE donatii SET dus_la_buletin = true WHERE email = $1 AND acord_buletin = true",
    [email],
  ).catch(() => undefined);

  await notaAbonarea(email, lista, nume ?? null, sursa, dinPanou).catch(() => undefined);
  return true;
}

/**
 * Rândul din `abonati_buletin` și anunțul către asociație.
 *
 * Anunțul pleacă numai la o abonare **nouă** sau la o reabonare după
 * dezabonare: același om care bifează iar la a doua donație nu e o veste.
 */
async function notaAbonarea(
  email: string,
  lista: "persoane" | "firme",
  nume: string | null,
  sursa: SursaAbonare,
  dinPanou?: DinPanou,
): Promise<void> {
  const nou = await intreaba<{ email: string }>(
    `INSERT INTO abonati_buletin (email, nume, lista, sursa, adaugat_de, acord_nota)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE
       SET dezabonat_la = NULL, creat_la = now(), sursa = EXCLUDED.sursa,
           lista = EXCLUDED.lista, nume = COALESCE(EXCLUDED.nume, abonati_buletin.nume),
           adaugat_de = EXCLUDED.adaugat_de, acord_nota = EXCLUDED.acord_nota
       WHERE abonati_buletin.dezabonat_la IS NOT NULL
     RETURNING email`,
    [email, nume, lista, sursa, dinPanou?.adaugatDe ?? null, dinPanou?.acordNota ?? null],
  );
  // Cine adaugă din panou știe deja: nu-i trimitem anunț despre ce tocmai a făcut.
  if (!nou.length || sursa === "panou") return;
  await anuntaAbonarea({ email, nume, lista, sursa: NUMELE_SURSEI[sursa] }).catch(() => false);
  await notificaPanoul({
    titlu: "Abonat nou la buletin",
    text: `${nume?.trim().split(/\s+/)[0] || "Cineva"} s-a abonat (${NUMELE_SURSEI[sursa].toLowerCase()}).`,
    adresa: "/admin/abonati",
  }).catch(() => 0);
}

export type Abonat = {
  email: string;
  nume: string | null;
  lista: string;
  sursa: SursaAbonare;
  creatLa: string;
  dezabonatLa: string | null;
  adaugatDe: string | null;
  acordNota: string | null;
};

/**
 * Starea unei adrese în MailerLite: „active”, „unsubscribed” etc., sau null
 * dacă nu e acolo. Adăugarea din panou o întreabă ca să nu reaboneze pe
 * cineva care s-a dezabonat: o listă veche de pe hârtie nu bate „nu mai vreau”.
 */
export async function stareaInMailerLite(email: string): Promise<string | null> {
  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return null;
  const baza =
    process.env.MAILERLITE_API?.replace(/\/+$/, "") ?? "https://connect.mailerlite.com/api";
  const r = await laMailerLite(`${baza}/subscribers/${encodeURIComponent(email)}`, {
    headers: { Authorization: `Bearer ${cheie}`, Accept: "application/json" },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`MailerLite ${r.status}`);
  const corp = (await r.json().catch(() => ({}))) as { data?: { status?: string } };
  return corp.data?.status ?? null;
}

/** Adresele deja abonate (active), dintr-o listă. */
export async function dejaAbonati(adrese: string[]): Promise<Set<string>> {
  if (!adrese.length) return new Set();
  const r = await intreaba<{ email: string }>(
    "SELECT email FROM abonati_buletin WHERE dezabonat_la IS NULL AND lower(email) = ANY($1)",
    [adrese.map((a) => a.toLowerCase())],
  );
  return new Set(r.map((x) => x.email.toLowerCase()));
}

export async function abonati(limita = 1000): Promise<Abonat[]> {
  const r = await intreaba<{
    email: string;
    nume: string | null;
    lista: string;
    sursa: string;
    creat_la: Date;
    dezabonat_la: Date | null;
    adaugat_de: string | null;
    acord_nota: string | null;
  }>("SELECT * FROM abonati_buletin ORDER BY creat_la DESC LIMIT $1", [limita]);
  return r.map((x) => ({
    email: x.email,
    nume: x.nume,
    lista: x.lista,
    sursa: (x.sursa in NUMELE_SURSEI ? x.sursa : "formular") as SursaAbonare,
    creatLa: x.creat_la.toISOString(),
    dezabonatLa: x.dezabonat_la?.toISOString() ?? null,
    adaugatDe: x.adaugat_de,
    acordNota: x.acord_nota,
  }));
}

/**
 * Scoate un om de pe listă.
 *
 * MailerLite nu are o rută „dezabonează după adresă”: trebuie întâi găsit
 * identificatorul abonatului, apoi pus pe `unsubscribed`. Nu se șterge
 * abonatul — MailerLite păstrează dezabonații tocmai ca să nu poată fi
 * reabonați din greșeală la următorul import.
 *
 * `dus_la_buletin` se pune pe `false` indiferent dacă MailerLite a răspuns:
 * dacă omul a cerut să nu mai primească, evidența noastră trebuie să arate
 * asta, iar dacă apelul a eșuat, e mai bine să încercăm din nou decât să
 * credem că e abonat când nu e.
 */
export async function daJosDinBuletin(email: string): Promise<boolean> {
  await intreaba(
    "UPDATE donatii SET acord_buletin = false, dus_la_buletin = false WHERE email = $1",
    [email],
  ).catch(() => undefined);
  await intreaba(
    "UPDATE abonati_buletin SET dezabonat_la = now() WHERE email = $1 AND dezabonat_la IS NULL",
    [email],
  ).catch(() => undefined);

  const cheie = mediu("MAILERLITE_API_KEY");
  if (!cheie) return false;

  const antete = {
    Authorization: `Bearer ${cheie}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  // Aceeași bază ca la abonare: scrisă fix, nicio probă nu putea ajunge aici.
  const baza = process.env.MAILERLITE_API?.replace(/\/+$/, "") ?? "https://connect.mailerlite.com/api";

  try {
    const cautare = await fetch(
      `${baza}/subscribers/${encodeURIComponent(email)}`,
      { headers: antete },
    );
    if (!cautare.ok) {
      // 404 înseamnă că nici nu era pe listă. Nimic de făcut, și nu e o pană.
      return cautare.status === 404;
    }
    const corp = (await cautare.json()) as { data?: { id?: string } };
    const id = corp.data?.id;
    if (!id) return false;

    const oprire = await fetch(
      `${baza}/subscribers/${id}`,
      {
        method: "PUT",
        headers: antete,
        body: JSON.stringify({ status: "unsubscribed" }),
      },
    );
    if (!oprire.ok) console.error(`[mailerlite] ${oprire.status} la dezabonarea unei adrese`);
    return oprire.ok;
  } catch (e) {
    console.error(`[mailerlite] rețea la dezabonare: ${(e as Error).message}`);
    return false;
  }
}
