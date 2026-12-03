import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  areParolaConfigurata,
  arePermisiune,
  esteAutentificat,
} from "@/lib/admin";
import { areBazaDeDate } from "@/lib/baza";
import { NUMELE_SURSEI, type SursaAbonare, abonati, areBuletin } from "@/lib/buletin";
import { type AbonatMailerLite, abonatiiGrupului, grupuri, totalInCont } from "@/lib/email/mailerlite";
import Cadru from "@/componente/admin/Cadru";
import { ButonPrincipal, CardCifra } from "@/componente/admin/ui";
import { Building2, Mail, Users } from "lucide-react";
import Intrare from "@/componente/admin/Intrare";
import FaraDrept from "@/componente/admin/FaraDrept";

export const metadata: Metadata = {
  title: "Abonați la buletin",
  robots: { index: false, follow: false },
};

/**
 * Câți abonați are asociația și de unde au venit.
 *
 * **Lista adevărată e în MailerLite**, și de acolo vin cifrele mari de sus, la
 * fiecare deschidere a paginii: persoane fizice, firme, total. Site-ul nu ține
 * o copie a listei; ține doar un rând pe fiecare abonare făcută prin el (de
 * unde, când, în ce listă, și acordul pentru cei puși de mână), ca să se poată
 * spune de unde vin oamenii. Cei de dinainte de 4 noiembrie 2026 sunt numai
 * în MailerLite și apar ca „de dinainte”.
 */

type Lista = "persoane" | "firme";
type Cautare = { sursa?: string; lista?: string; gresit?: string };

const SURSE: SursaAbonare[] = ["panou", "donatie", "formular", "cont"];
type Sursa = SursaAbonare | "mailerlite";
const NUME_SURSA: Record<Sursa, string> = { ...NUMELE_SURSEI, mailerlite: "Din MailerLite, de dinainte" };

export default function PaginaAbonati({ searchParams }: { searchParams: Promise<Cautare> }) {
  return (
    <Suspense fallback={<Cadru titlu="Abonați la buletin">Se încarcă…</Cadru>}>
      <Continut searchParams={searchParams} />
    </Suspense>
  );
}

async function Continut({ searchParams }: { searchParams: Promise<Cautare> }) {
  await connection();
  const { sursa, lista: listaCeruta, gresit } = await searchParams;
  const activ = "/admin/abonati";

  if (!areParolaConfigurata()) {
    return (
      <Cadru titlu="Abonați la buletin" activ={activ}>
        <p className="text-amplu text-cerneala-moale">Panoul nu e configurat.</p>
      </Cadru>
    );
  }
  if (!(await esteAutentificat())) {
    return (
      <Cadru titlu="Intră în panou" activ={activ} faraMeniu>
        <Intrare gresit={Boolean(gresit)} bazaCazuta={gresit === "baza"} unde={activ} />
      </Cadru>
    );
  }
  if (!(await arePermisiune(activ))) return <FaraDrept titlu="Abonați la buletin" activ={activ} />;
  if (!areBazaDeDate()) {
    return (
      <Cadru titlu="Abonați la buletin" activ={activ}>
        <p className="text-amplu text-cerneala-moale">Lipsește baza de date.</p>
      </Cadru>
    );
  }

  const [aiNostri, deLaMailerLite, mlPersoane, mlFirme, inCont] = await Promise.all([
    abonati(5000),
    grupuri().catch(() => []),
    abonatiiGrupului(process.env.MAILERLITE_GROUP_ID ?? "").catch(() => null),
    abonatiiGrupului(process.env.MAILERLITE_GROUP_FIRME ?? "").catch(() => null),
    totalInCont().catch(() => null),
  ]);
  /*
    Lista de jos: ce știe site-ul, plus cine e în MailerLite și site-ul nu
    l-a văzut venind — abonații de dinainte de 4 noiembrie 2026 sau puși
    direct în MailerLite. Ei apar cu sursa „mailerlite”.
  */
  const stiuti = new Set(aiNostri.map((a) => a.email.toLowerCase()));
  const dinMailerLite = (l: Lista, lista: AbonatMailerLite[] | null) =>
    (lista ?? [])
      .filter((a) => !stiuti.has(a.email))
      .map((a) => ({
        email: a.email,
        nume: a.nume,
        lista: l,
        sursa: "mailerlite" as const,
        creatLa: a.abonatLa ?? "",
        dezabonatLa: null,
        adaugatDe: null,
        acordNota: a.sursa ? `în MailerLite: ${a.sursa}` : null,
      }));
  const toti = [...aiNostri, ...dinMailerLite("persoane", mlPersoane), ...dinMailerLite("firme", mlFirme)];

  // Cifrele adevărate, din MailerLite: grupul fiecărei liste, după identificatorul din Railway.
  const grupPersoane = deLaMailerLite.find((g) => g.id === process.env.MAILERLITE_GROUP_ID);
  const grupFirme = deLaMailerLite.find((g) => g.id === process.env.MAILERLITE_GROUP_FIRME);
  const inMailerLite: Record<Lista, number | null> = {
    persoane: grupPersoane?.activi ?? null,
    firme: grupFirme?.activi ?? null,
  };

  const activi = toti.filter((a) => !a.dezabonatLa);
  const cati = (s: Sursa | null, l: Lista) =>
    activi.filter((a) => (s === null || a.sursa === s) && (a.lista === "firme" ? "firme" : "persoane") === l).length;
  // „De dinainte”: cei citiți din MailerLite pe care site-ul nu i-a văzut venind.
  const deDinainte = (l: Lista): number | null =>
    (l === "persoane" ? mlPersoane : mlFirme) === null ? null : cati("mailerlite", l);

  const sursaAleasa = sursa && sursa in NUME_SURSA ? (sursa as Sursa) : null;
  const listaAleasa: Lista | null = listaCeruta === "firme" || listaCeruta === "persoane" ? listaCeruta : null;
  const lista = toti.filter(
    (a) =>
      (!sursaAleasa || a.sursa === sursaAleasa) &&
      (!listaAleasa || (a.lista === "firme" ? "firme" : "persoane") === listaAleasa),
  );
  const leg = (s: Sursa | null, l: Lista | null) => {
    const q = new URLSearchParams();
    if (s) q.set("sursa", s);
    if (l) q.set("lista", l);
    return `${activ}${q.size ? `?${q}` : ""}#lista`;
  };

  const nr = (n: number | null) => (n === null ? "—" : n.toLocaleString("ro-RO"));

  return (
    <Cadru
      titlu="Abonați la buletin"
      activ={activ}
      actiuni={
        <ButonPrincipal href="/admin/abonati/incarca">Încarcă abonați</ButonPrincipal>
      }
    >
      {/* Cifrele mari: din MailerLite, la fiecare deschidere. */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <CardCifra sectiune="promovare" I={Users} eticheta="Persoane" valoare={nr(inMailerLite.persoane)} context="în lista din MailerLite" />
        <CardCifra sectiune="promovare" I={Building2} eticheta="Firme" valoare={nr(inMailerLite.firme)} context="în lista din MailerLite" />
        <CardCifra
          sectiune="promovare"
          I={Mail}
          eticheta="Total"
          valoare={
            inMailerLite.persoane === null && inMailerLite.firme === null
              ? "—"
              : nr((inMailerLite.persoane ?? 0) + (inMailerLite.firme ?? 0))
          }
        />
      </div>
      <p className="mt-2 text-nota text-cerneala-slab">
        {inMailerLite.persoane !== null || inMailerLite.firme !== null
          ? "Abonați activi în MailerLite, acum. Dezabonații nu se numără."
          : areBuletin()
            ? "MailerLite n-a răspuns acum, sau grupurile din Railway (MAILERLITE_GROUP_ID, MAILERLITE_GROUP_FIRME) nu se potrivesc."
            : "MailerLite nu e legat (MAILERLITE_API_KEY)."}
      </p>

      {/* Tot contul MailerLite: celelalte liste și cei fără listă nu primesc nimic din platformă. */}
      {(inCont !== null || deLaMailerLite.length > 0) && (
        <section className="mt-8">
          <h2 className="font-titlu text-amplu font-extrabold text-cerneala">Tot contul MailerLite</h2>
          {inCont !== null && (
            <p className="mt-2 text-mic text-cerneala-moale">
              Abonați activi în tot contul, în orice listă sau în niciuna: <strong className="text-cerneala">{nr(inCont)}</strong>.
              {inCont > (inMailerLite.persoane ?? 0) + (inMailerLite.firme ?? 0) &&
                ` Platforma trimite numai la listele „persoane” și „firme”. Cei din afara lor nu primesc nimic de aici: în MailerLite, la Subscribers, se bifează și se pun în listă (Actions → Add to group).`}
            </p>
          )}
          {deLaMailerLite.length > 0 && (
            <ul className="mt-3 grid gap-1 text-mic">
              {deLaMailerLite.map((g) => (
                <li key={g.id} className="flex justify-between gap-4 border-b border-hartie-umbra py-1.5">
                  <span>
                    {g.nume}
                    {g.id === process.env.MAILERLITE_GROUP_ID && <span className="text-cerneala-slab"> · lista „persoane” a site-ului</span>}
                    {g.id === process.env.MAILERLITE_GROUP_FIRME && <span className="text-cerneala-slab"> · lista „firme” a site-ului</span>}
                  </span>
                  <span className="font-semibold">{nr(g.activi)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* De unde au venit: rânduri pe sursă, coloane pe listă. */}
      <section className="mt-8">
        <h2 className="font-titlu text-amplu font-extrabold text-cerneala">De unde au venit</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-mic">
            <thead>
              <tr className="border-b border-hartie-umbra text-left text-cerneala-slab">
                <th className="py-2 pr-4 font-semibold">Cum</th>
                <th className="py-2 pr-4 text-right font-semibold">Persoane fizice</th>
                <th className="py-2 pr-4 text-right font-semibold">Firme</th>
                <th className="py-2 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {SURSE.map((s) => (
                <tr key={s} className="border-b border-hartie-umbra">
                  <td className="py-2 pr-4">
                    <a href={leg(s, null)} className="font-semibold text-cerneala underline-offset-2 hover:underline">
                      {s === "panou" ? "Încărcați manual" : NUMELE_SURSEI[s]}
                    </a>
                  </td>
                  <td className="py-2 pr-4 text-right">
                    <a href={leg(s, "persoane")} className="hover:underline">{cati(s, "persoane")}</a>
                  </td>
                  <td className="py-2 pr-4 text-right">
                    <a href={leg(s, "firme")} className="hover:underline">{cati(s, "firme")}</a>
                  </td>
                  <td className="py-2 text-right font-semibold">{cati(s, "persoane") + cati(s, "firme")}</td>
                </tr>
              ))}
              <tr className="border-b border-hartie-umbra text-cerneala-moale">
                <td className="py-2 pr-4">
                  <a href={leg("mailerlite", null)} className="underline-offset-2 hover:underline">
                    De dinainte de 4 noiembrie 2026, sau puși direct în MailerLite
                  </a>
                </td>
                <td className="py-2 pr-4 text-right">{nr(deDinainte("persoane"))}</td>
                <td className="py-2 pr-4 text-right">{nr(deDinainte("firme"))}</td>
                <td className="py-2 text-right">
                  {deDinainte("persoane") === null && deDinainte("firme") === null
                    ? "—"
                    : nr((deDinainte("persoane") ?? 0) + (deDinainte("firme") ?? 0))}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 max-w-3xl text-nota text-cerneala-slab">
          La fiecare abonare de pe site (newsletter, donație, cont) primiți un e-mail și, dacă ați pornit notificările, o notificare pe telefon. Pentru adresele încărcate de voi nu primiți nimic.
        </p>
      </section>

      {/* Lista, cu filtre pe sursă și pe listă. */}
      <section id="lista" className="mt-10">
        <div className="flex flex-wrap items-center gap-2">
          <Filtru href={leg(null, null)} activ={!sursaAleasa && !listaAleasa}>Toți</Filtru>
          <Filtru href={leg(sursaAleasa, "persoane")} activ={listaAleasa === "persoane"}>Persoane fizice</Filtru>
          <Filtru href={leg(sursaAleasa, "firme")} activ={listaAleasa === "firme"}>Firme</Filtru>
          <span aria-hidden className="mx-1 text-cerneala-slab">|</span>
          {SURSE.map((s) => (
            <Filtru key={s} href={leg(s, listaAleasa)} activ={sursaAleasa === s}>
              {s === "panou" ? "Manual" : s === "donatie" ? "Donații" : s === "formular" ? "Newsletter" : "Cont"}
            </Filtru>
          ))}
          <Filtru href={leg("mailerlite", listaAleasa)} activ={sursaAleasa === "mailerlite"}>
            Din MailerLite
          </Filtru>
        </div>

        {lista.length === 0 ? (
          <p className="mt-6 text-amplu text-cerneala-moale">
            {mlPersoane === null && mlFirme === null && areBuletin()
              ? "MailerLite n-a răspuns acum, iar site-ul n-are încă nicio abonare notată aici."
              : "Nicio abonare aici."}
          </p>
        ) : (
          <ul className="mt-5 grid gap-2">
            {lista.slice(0, 500).map((a) => (
              <li
                key={a.email}
                className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 colt-a border border-hartie-umbra p-4 ${
                  a.dezabonatLa ? "bg-hartie-calda text-cerneala-slab" : "bg-hartie"
                }`}
              >
                <span className="font-titlu font-bold text-cerneala">{a.nume || a.email}</span>
                {a.nume && (
                  <a href={`mailto:${a.email}`} className="text-mic text-caramiziu-700 underline underline-offset-2">
                    {a.email}
                  </a>
                )}
                <span className="text-nota text-cerneala-moale">
                  {a.lista === "firme" ? "Firmă" : "Persoană fizică"} ·{" "}
                  {a.sursa === "panou" ? "încărcat manual" : NUME_SURSA[a.sursa].toLowerCase()}
                  {a.creatLa && ` · ${new Date(a.creatLa).toLocaleDateString("ro-RO", { day: "numeric", month: "long", year: "numeric" })}`}
                  {a.dezabonatLa && " · s-a dezabonat"}
                </span>
                {a.sursa === "panou" && (
                  <span className="basis-full text-nota text-cerneala-slab">
                    Încărcat de {a.adaugatDe ?? "parola asociației"}
                    {a.acordNota ? ` · acordul: ${a.acordNota}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {lista.length > 500 && (
          <p className="mt-3 text-nota text-cerneala-slab">Se văd primii 500. Restul sunt în MailerLite.</p>
        )}
      </section>
    </Cadru>
  );
}

function Filtru({ href, activ, children }: { href: string; activ: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href}
      aria-current={activ ? "page" : undefined}
      className={`rounded-full px-4 py-2 font-titlu text-mic font-bold ${
        activ ? "bg-cerneala text-hartie" : "border border-hartie-umbra bg-hartie text-cerneala"
      }`}
    >
      {children}
    </a>
  );
}
