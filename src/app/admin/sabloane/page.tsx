import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  areParolaConfigurata,
  arePermisiune,
  esteAutentificat,
} from "@/lib/admin";
import { areBazaDeDate } from "@/lib/baza";
import { campaniileDeRaportat } from "@/lib/rapoarte/date";
import { areCampanii, campaniiTrimise, type CampanieTrimisa, grupuri } from "@/lib/email/mailerlite";
import { areEmail } from "@/lib/email/trimite";
import {
  FELURI_SABLON,
  bucatiPentruEditor,
  esteFelSablon,
  type FelSablon,
} from "@/lib/email/campanie-sabloane";
import Cadru from "@/componente/admin/Cadru";
import FileEmailuri from "@/componente/admin/FileEmailuri";
import Intrare from "@/componente/admin/Intrare";
import FaraDrept from "@/componente/admin/FaraDrept";
import CumScriem from "@/componente/admin/CumScriem";
import EmailPeLoc from "@/componente/admin/EmailPeLoc";

export const metadata: Metadata = {
  title: "Șabloane de e-mail",
  robots: { index: false, follow: false },
};

/**
 * Cele două șabloane de campanie, de umplut și de dus în MailerLite.
 *
 * **De ce există, dacă e-mailurile se fac în MailerLite.** Pentru că
 * butoanele nu se fac în MailerLite. Un e-mail de campanie are nevoie de
 * zece-douăsprezece căi de a ajuta — card, lunar, 3,5%, SMS, transfer, ziua
 * ta, voluntariat — fiecare cu linkul ei, iar o firmă are nevoie de alte
 * patru. Construite de mână în editorul lui MailerLite, la fiecare campanie,
 * ies de fiecare dată altfel și mai lipsește câte unul. Aici se scriu titlul,
 * textul și poza; restul e deja făcut și verificat.
 *
 * **Pagina nu trimite nimic către listă.** Face cel mult o ciornă, pe care
 * omul o deschide în MailerLite, o probează pe propria adresă și o trimite de
 * acolo. Un e-mail plecat spre mii de oameni nu se mai poate retrage.
 */

const RATAT: Record<string, string> = {
  poza: "Poza are nevoie de o descriere. Fără ea, cine nu vede imaginea nu află ce era în ea.",
  adresa:
    "O adresă de e-mail pentru probă nu e scrisă corect. Pune cel mult zece, despărțite prin virgulă.",
  "fara-resend":
    "Lipsește RESEND_API_KEY din Railway, deci proba nu poate pleca. Descarcă HTML-ul și încarcă-l direct în MailerLite.",
  mailerlite: "MailerLite n-a primit campania. Nu a plecat nimic.",
  "fara-data": "Pentru programare alege ziua și ora.",
  "data-trecuta": "Ziua și ora alese au trecut deja (sau sunt în mai puțin de 10 minute). Alege una mai târzie.",
  neplecata:
    "Campania NU a plecat. Textul e salvat în MailerLite, ca ciornă (Campaigns → Drafts), deci nu trebuie scris din nou.",
  "fara-lista":
    "Alege cel puțin o listă din MailerLite, altfel campania n-are cui să plece.",
  neconfirmat: "Bifează confirmarea de sub buton. Fără ea nu pleacă nimic.",
  fel: "Alege pentru cine e e-mailul.",
  "poza-mare":
    "Fotografia e prea mare. Alege una mai mică de 6 MB sau micșoreaz-o întâi.",
  "proba-nu":
    "Proba n-a putut pleca: serverul de e-mail n-a răspuns. Încearcă peste câteva minute; cauza e în jurnalul serverului, nu în ce ai scris tu.",
  gol: "Scrie titlul și textul campaniei. Fără ele ar pleca textul de exemplu din șablon.",
  "titlu-lung": "Titlul are peste 160 de semne. Scurtează-l.",
  "poza-tip":
    "Fișierul ăla nu e o fotografie. Merg JPG, PNG și WebP — nu și PDF sau document.",
  "poza-urcare":
    "Fotografia n-a ajuns în depozit. Mai încearcă o dată; dacă nici a doua oară nu merge, spune-i dezvoltatorului.",
  "fara-cloudinary":
    "Urcarea fotografiilor nu e configurată. Până se rezolvă, poți folosi identificatorul unei fotografii care e deja pe site.",
};

const FACUT: Record<string, string> = {
  proba: "Proba a plecat. Uită-te la ea în inbox, pe telefon și pe calculator.",
  ciorna:
    "Ciorna e în MailerLite. Deschide-o acolo, trimite-ți o probă de la ei și abia apoi apasă pe trimitere.",
  programata: "Campania e programată.",
  trimisa:
    "Campania a plecat. O trimite MailerLite, de pe serverele lor; cine a deschis-o și cine a apăsat se vede acolo, la statistici.",
};

export default function PaginaSabloane({
  searchParams,
}: {
  searchParams: Promise<{
    gresit?: string;
    fel?: string;
    ratat?: string;
    facut?: string;
    mesaj?: string;
    cand?: string;
  }>;
}) {
  return (
    <Suspense fallback={<Cadru titlu="Șabloane de e-mail">Se încarcă…</Cadru>}>
      <Continut searchParams={searchParams} />
    </Suspense>
  );
}

const CLASA_CAMP =
  "w-full rounded-moale border border-hartie-umbra bg-hartie px-3 py-2.5 font-titlu text-mic text-cerneala";

function Eticheta({
  htmlFor,
  copii,
  nota,
}: {
  htmlFor: string;
  copii: string;
  nota?: string;
}) {
  return (
    <label htmlFor={htmlFor} className="block">
      <span className="font-titlu text-mic font-bold text-cerneala">
        {copii}
      </span>
      {nota && (
        <span className="mt-0.5 block text-nota text-cerneala-slab">
          {nota}
        </span>
      )}
    </label>
  );
}

async function Continut({
  searchParams,
}: {
  searchParams: Promise<{
    gresit?: string;
    fel?: string;
    ratat?: string;
    facut?: string;
    mesaj?: string;
    cand?: string;
  }>;
}) {
  await connection();
  const { gresit, fel, ratat, facut, mesaj, cand } = await searchParams;

  if (!areParolaConfigurata()) {
    return (
      <Cadru titlu="Șabloane de e-mail" activ="/admin/sabloane">
        <p className="max-w-2xl text-amplu text-cerneala-moale">
          Panoul nu e configurat. Setează{" "}
          <code className="rounded bg-hartie-umbra px-1.5 py-0.5">
            PAROLA_ADMIN
          </code>{" "}
          în Railway.
        </p>
      </Cadru>
    );
  }

  if (!(await esteAutentificat())) {
    return (
      <Cadru titlu="Intră în panou" activ="/admin/sabloane" faraMeniu>
        <Intrare gresit={Boolean(gresit)} bazaCazuta={gresit === "baza"} unde="/admin/sabloane" />
      </Cadru>
    );
  }

  if (!(await arePermisiune("/admin/sabloane"))) {
    return <FaraDrept titlu="Șabloane de e-mail" activ="/admin/sabloane" />;
  }

  const ales: FelSablon = esteFelSablon(fel) ? fel : "persoane";
  const desen = { persoane: bucatiPentruEditor("persoane"), firme: bucatiPentruEditor("firme") };
  const [liste, campanii, trimise] = await Promise.all([
    areCampanii() ? grupuri().catch(() => []) : Promise.resolve([]),
    areBazaDeDate()
      ? campaniileDeRaportat().catch(() => [])
      : Promise.resolve([]),
    areCampanii() ? campaniiTrimise().catch(() => []) : Promise.resolve([] as CampanieTrimisa[]),
  ]);

  return (
    <Cadru
      titlu="E-mailuri"
      descriere="Șabloane de e-mail pentru campanii: scrii titlul și textul, adaugi o poză, iar butoanele de donație sunt deja puse."
      activ="/admin/sabloane"
    >
      <FileEmailuri aici="sabloane" />
      {ratat && (
        <p
          role="alert"
          className="mb-6 colt-mic-a bg-caramiziu-50 px-4 py-3 text-mic font-semibold text-caramiziu-900"
        >
          {RATAT[ratat] ?? "Ceva n-a mers."} {mesaj}
        </p>
      )}
      {facut && FACUT[facut] && (
        <p
          role="status"
          className="mb-6 colt-mic-a bg-turcoaz-50 px-4 py-3 text-mic font-semibold text-turcoaz-900"
        >
          {FACUT[facut]}
          {facut === "programata" && cand && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(cand) && (
            <>
              {" "}Pleacă pe{" "}
              <strong>
                {new Date(`${cand.slice(0, 10)}T12:00:00Z`).toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
                , la {cand.slice(11)}
              </strong>
              , ora României. O poți anula din MailerLite, la Campaigns → Scheduled, până atunci.
            </>
          )}
        </p>
      )}

      <div className="grid max-w-3xl gap-8">
        <div className="grid gap-5">
          <form
            id="formular-sablon"
            action="/api/admin/sablon"
            method="post"
            encType="multipart/form-data"
            target="_blank"
            className="grid gap-5"
          >
            {/*
            Pentru cine e e-mailul.

            Nu un detaliu de stil: schimbă toate butoanele de dedesubt. Un om
            donează cu cardul sau prin SMS; o firmă semnează un contract de
            sponsorizare. Lista aleasă în MailerLite trebuie să fie aceeași cu
            șablonul — un e-mail despre contracte de sponsorizare trimis
            donatorilor persoane fizice e o campanie pierdută.
          */}
            <fieldset className="grid gap-3">
              <legend className="font-titlu text-mic font-bold text-cerneala">
                Pentru cine
              </legend>
              {FELURI_SABLON.map((f) => (
                <label
                  key={f.id}
                  className="flex cursor-pointer items-start gap-3 colt-mic-a border border-hartie-umbra bg-hartie p-4 has-checked:border-caramiziu-700 has-checked:bg-caramiziu-50"
                >
                  <input
                    type="radio"
                    name="fel"
                    value={f.id}
                    defaultChecked={f.id === ales}
                    className="mt-1 size-4 accent-caramiziu-700"
                  />
                  <span>
                    <span className="block font-titlu text-mic font-bold text-cerneala">
                      {f.eticheta}
                    </span>
                    <span className="mt-0.5 block text-nota text-cerneala-moale">
                      {f.descriere}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <CumScriem />


            {campanii.length > 0 && (
              <div className="grid gap-2">
                <Eticheta
                  htmlFor="campanie"
                  copii="Campania de pe site (dacă e una)"
                  nota="Donațiile venite din e-mail se numără atunci pe campania asta."
                />
                <select id="campanie" name="campanie" className={CLASA_CAMP}>
                  <option value="">— fără campanie —</option>
                  {campanii.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.titlu}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/*
              Ce apare în e-mail: fundraiserul compune e-mailul bloc cu bloc
              (noiembrie 2026, „să aleg ce apare în mailuri”). Previzualizarea
              se redesenează la fiecare schimbare.
            */}
            <EmailPeLoc felInitial={ales} desen={desen} />

            {/*
            Butoanele, în ordinea în care se folosesc: te uiți, îți trimiți o
            probă, și abia la urmă faci ciorna. `formTarget` le desparte —
            previzualizarea și descărcarea deschid o filă nouă, celelalte se
            întorc pe pagină cu un mesaj.
          */}
            <div className="flex flex-wrap gap-2.5 border-t border-hartie-umbra pt-5">
              <button
                type="submit"
                name="fac"
                value="vezi"
                className="rounded-full bg-caramiziu-700 px-5 py-2.5 font-titlu text-mic font-bold text-hartie transition-colors hover:bg-caramiziu-800"
              >
                Vezi cum arată
              </button>
              <button
                type="submit"
                name="fac"
                value="descarca"
                className="colt-mic-a border border-hartie-umbra bg-hartie px-5 py-2.5 font-titlu text-mic font-semibold text-cerneala transition-colors hover:border-caramiziu-700 hover:text-caramiziu-800"
              >
                Descarcă HTML-ul
              </button>
            </div>

            <div className="grid gap-3 colt-a border border-hartie-umbra bg-hartie p-5">
              <Eticheta
                htmlFor="catre"
                copii="Trimite-ți o probă"
                nota="Poți pune mai multe adrese, despărțite prin virgulă. Fiecare o primește separat."
              />
              <div className="flex flex-wrap gap-2.5">
                <input
                  id="catre"
                  name="catre"
                  type="text"
                  placeholder="adresa ta, a colegei, …"
                  autoComplete="email"
                  className={`${CLASA_CAMP} sm:max-w-md`}
                />
                <button
                  type="submit"
                  name="fac"
                  value="proba"
                  formTarget="_self"
                  disabled={!areEmail()}
                  className="rounded-full bg-cerneala px-5 py-2.5 font-titlu text-mic font-bold text-hartie transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-cerneala-slab"
                >
                  Trimite-ți o probă
                </button>
              </div>
              {!areEmail() && (
                <p className="text-nota text-cerneala-slab">
                  Are nevoie de RESEND_API_KEY în Railway.
                </p>
              )}
            </div>

            <div className="grid gap-3 colt-a border border-hartie-umbra bg-hartie p-5">
              <Eticheta
                htmlFor="subiect"
                copii="Trimite campania"
                nota="Pleacă direct de aici, la lista bifată. Nu trebuie să intri în MailerLite."
              />
              <input
                id="subiect"
                name="subiect"
                type="text"
                maxLength={160}
                placeholder="Subiectul din inbox (dacă e altul decât titlul)"
                className={CLASA_CAMP}
              />
              {liste.length > 0 ? (
                <fieldset className="grid gap-2">
                  <legend className="text-nota text-cerneala-slab">
                    Grupurile din MailerLite
                  </legend>
                  {liste.map((g) => (
                    <label
                      key={g.id}
                      className="flex items-center gap-2.5 text-mic text-cerneala-moale"
                    >
                      <input
                        type="checkbox"
                        name="grup"
                        value={g.id}
                        /*
                        Lista potrivită șablonului vine bifată: firmele pentru
                        șablonul de firme, persoanele pentru celălalt. Un
                        e-mail către firme plecat la persoane fizice (sau
                        invers) e greșeala cea mai ușor de făcut aici.
                      */
                        defaultChecked={
                          g.id ===
                          (ales === "firme"
                            ? process.env.MAILERLITE_GROUP_FIRME
                            : process.env.MAILERLITE_GROUP_ID)
                        }
                        className="size-4 accent-caramiziu-700"
                      />
                      {g.nume}
                      <span className="text-cerneala-slab tabular-nums">
                        · {g.activi.toLocaleString("ro-RO")} abonați
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="text-nota text-cerneala-slab">
                  {areCampanii()
                    ? "Nu s-a putut citi lista de grupuri din MailerLite. Ciorna se face oricum, fără grup, și i se alege lista acolo."
                    : "Lipsește MAILERLITE_API_KEY din Railway. Până atunci, descarcă HTML-ul și fă campania direct în MailerLite, cu editorul de cod."}
                </p>
              )}
              <div>
                <button
                  type="submit"
                  name="fac"
                  value="ciorna"
                  formTarget="_self"
                  disabled={!areCampanii()}
                  className="rounded-full border-2 border-cerneala/15 px-5 py-2 font-titlu text-mic font-bold text-cerneala transition-colors hover:border-caramiziu-400 disabled:cursor-not-allowed disabled:text-cerneala-slab"
                >
                  Fă ciorna în MailerLite
                </button>
              </div>
              {/*
              Trimiterea, despărțită de ciornă printr-o linie și o bifă. Bifa
              e verificată și pe server: fără ea nu pleacă nimic, oricum ar
              fi trimis formularul.
            */}
              <div className="mt-2 grid gap-3 border-t border-hartie-umbra pt-4">
                <label className="flex items-start gap-2.5 text-mic text-cerneala">
                  <input
                    type="checkbox"
                    name="confirm"
                    value="da"
                    className="mt-0.5 size-4 shrink-0 accent-caramiziu-700"
                  />
                  Mi-am trimis proba și am citit-o. Știu că mesajul pleacă (acum
                  sau la ora programată) la toți abonații listelor bifate.
                </label>
                <div className="flex flex-wrap items-end gap-3">
                  <button
                    type="submit"
                    name="fac"
                    value="trimite"
                    formTarget="_self"
                    disabled={!areCampanii() || liste.length === 0}
                    className="rounded-full bg-caramiziu-700 px-5 py-2.5 font-titlu text-mic font-bold text-hartie transition-colors hover:bg-caramiziu-800 disabled:cursor-not-allowed disabled:bg-cerneala-slab"
                  >
                    Trimite campania acum
                  </button>
                  <span className="text-nota text-cerneala-slab">sau</span>
                  <label className="grid gap-1 text-nota text-cerneala-moale">
                    Ziua
                    <input type="date" name="data" className="rounded-lg border border-hartie-umbra bg-hartie px-2 py-1.5 text-mic text-cerneala" />
                  </label>
                  <label className="grid gap-1 text-nota text-cerneala-moale">
                    Ora (a României)
                    <input type="time" name="ora" defaultValue="09:00" step={300} className="rounded-lg border border-hartie-umbra bg-hartie px-2 py-1.5 text-mic text-cerneala" />
                  </label>
                  <button
                    type="submit"
                    name="fac"
                    value="programeaza"
                    formTarget="_self"
                    disabled={!areCampanii() || liste.length === 0}
                    className="rounded-full border-2 border-caramiziu-700 px-5 py-2 font-titlu text-mic font-bold text-caramiziu-800 transition-colors hover:bg-caramiziu-50 disabled:cursor-not-allowed disabled:border-cerneala-slab disabled:text-cerneala-slab"
                  >
                    Programează
                  </button>
                </div>
              </div>
            </div>
          </form>

          <div className="colt-a border border-hartie-umbra bg-hartie-calda p-5">
            <h2 className="font-titlu text-mic font-bold text-cerneala">
              E-mailul pleacă direct de aici
            </h2>
            <p className="mt-1 text-nota text-cerneala-moale">
              Bifezi lista, confirmi și apeși „Trimite campania acum”. Campania pleacă prin contul MailerLite al asociației, fără să intri acolo. Linkul de dezabonare se pune automat.
            </p>
          </div>

          <CampaniiTrimise lista={trimise} />
        </div>
      </div>
    </Cadru>
  );
}

/** Cifrele campaniilor trimise, citite din MailerLite la deschiderea paginii. */
function CampaniiTrimise({ lista }: { lista: CampanieTrimisa[] }) {
  const nr = (n: number) => n.toLocaleString("ro-RO");
  const pr = (r: number | null) => (r === null ? "—" : `${(r * 100).toLocaleString("ro-RO", { maximumFractionDigits: 1 })}%`);
  const zi = (d: string | null) =>
    d ? new Date(`${d.replace(" ", "T")}${/[zZ]|[+-]\d\d:?\d\d$/.test(d) ? "" : "Z"}`).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
  return (
    <section id="trimise" className="grid gap-3">
      <h2 className="font-titlu text-amplu font-extrabold text-cerneala">Campaniile trimise</h2>
      <p className="text-nota text-cerneala-moale">
        Cifrele vin din MailerLite, la fiecare deschidere a paginii. „Deschis” nu e sigur: iPhone deschide singur
        e-mailurile, iar Outlook ascunde deschiderile. Clicul pe un link e un semn mai bun.
      </p>
      {lista.length === 0 ? (
        <p className="colt-a border border-hartie-umbra bg-hartie p-4 text-mic text-cerneala-moale">
          Nicio campanie trimisă încă din MailerLite.
        </p>
      ) : (
        <ul className="grid gap-3">
          {lista.map((c) => {
            const nedeschise = Math.max(0, c.primite - c.deschise);
            const cifre: Array<[string, string, string?]> = [
              ["Au primit", nr(c.primite)],
              ["Au deschis", nr(c.deschise), pr(c.rataDeschidere)],
              ["Nu au deschis", nr(nedeschise)],
              ["Au apăsat pe link", nr(c.clicuri), pr(c.rataClic)],
              ["S-au dezabonat", nr(c.dezabonati)],
              ["N-au primit (adresă greșită)", nr(c.neajunse)],
            ];
            return (
              <li key={c.id} className="colt-a border border-hartie-umbra bg-hartie p-4">
                <p className="font-titlu text-mic font-bold text-cerneala">{c.subiect ?? c.nume}</p>
                <p className="mt-0.5 text-nota text-cerneala-slab">
                  {c.stare}
                  {c.trimisaLa ? ` · ${zi(c.trimisaLa)}` : ""}
                  {c.liste ? ` · ${c.liste}` : ""}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                  {cifre.map(([eticheta, valoare, procent]) => (
                    <div key={eticheta}>
                      <dt className="text-nota text-cerneala-slab">{eticheta}</dt>
                      <dd className="font-titlu text-amplu font-extrabold text-cerneala">
                        {valoare}
                        {procent && <span className="ml-1.5 text-mic font-semibold text-turcoaz-700">{procent}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
