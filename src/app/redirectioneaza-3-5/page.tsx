import type { Metadata } from "next";
import { JsonLd, jsonLdFir, jsonLdIntrebari, metadate } from "@/app/seo";
import Link from "next/link";
import {
  ASOCIATIA,
  CONTURI,
  EMAIL,
  RUTE,
  TELEFON_PRINCIPAL,
} from "@/date/asociatie";
import { anulCurent } from "@/lib/an";
import Buton from "@/componente/Buton";
import Cifre from "@/componente/Cifre";
import { cifreSite } from "@/lib/cifre";
import { documenteGata } from "@/lib/documente-gata";
import { paragrafeBogate } from "@/componente/pagina/paragrafe-bogate";
import { completeazaCifrele, textelePaginilor } from "@/lib/texte-pagini";

/** Rând gol = paragraf nou, ca în panou. */
const paragrafe = paragrafeBogate;
import Decor from "@/componente/Decor";
import Fotografie from "@/componente/Fotografie";
import IndemnFinal from "@/componente/IndemnFinal";
import Pictograma from "@/componente/Pictograma";
import Val, { VAL_PESTE } from "@/componente/Val";
import Formular230 from "@/componente/pagina/Formular230";
import AntetPagina from "@/componente/pagina/AntetPagina";
import DeCopiat from "@/componente/pagina/DeCopiat";
import Intrebari, { type Intrebare } from "@/componente/pagina/Intrebari";
import TitluSectiune from "@/componente/pagina/TitluSectiune";

/*
  Titlul începe cu „Formularul 230”, nu cu „Redirecționează 3,5%”, pentru un
  motiv măsurat, nu presupus: în România se caută „formular 230” de 6.600 de
  ori pe lună, plus vreo 4.000 pe variante („formular 230 anaf 2026”,
  „formular 230 editabil”, „formular 230 pdf”), în timp ce „redirecționare 3,5
  din impozit” adună sub 400. Oamenii caută numele formularului; titlul
  trebuie să-l conțină, și de la început — Google îngroașă potrivirea și omul
  o vede în prima secundă.

  `titluAbsolut` pentru că șablonul („%s · Asociația Teona Ariana Suceava”) ar
  duce titlul la peste 70 de caractere, iar Google taie pe la 60. Denumirea
  intră scurtată în titlu și întreagă în descriere.
*/
export const metadata: Metadata = metadate({
  titlu: "Formularul 230 · 3,5% pentru Asociația Teona Ariana",
  titluAbsolut: true,
  descriere:
    "Formularul 230: redirecționezi 3,5% din impozitul pe venit către Asociația Teona Ariana Suceava, fără niciun cost. Îl completezi și îl semnezi online. Termen: 25 mai.",
  cale: "/redirectioneaza-3-5",
});

/**
 * Întrebările frecvente, în afara componentei: aceeași listă ajunge și pe
 * pagină, și în datele structurate (`FAQPage`), deci nu pot diverge.
 */
const INTREBARI: ReadonlyArray<Intrebare> = [
  {
    intrebare: "Ce înseamnă să redirecționez?",
    raspuns: (
      <p>
        Înseamnă că alegi ca 3,5% din impozitul pe venit, pe care oricum îl
        plătești statului, să ajungă la Asociația Teona Ariana. Faci asta
        completând Formularul 230 și îl depui o singură dată pe an.
      </p>
    ),
  },
  {
    intrebare: "Mă costă ceva?",
    raspuns: (
      <p>
        Nu. Nu plătești nimic în plus și nu pierzi nimic. Statul îți ia oricum
        impozitul pe venit, iar prin Formularul 230 alegi doar unde merge 3,5%
        din el. Dacă nu completezi formularul, acei bani rămân la stat.
      </p>
    ),
  },
  {
    intrebare: "Pot anula sau modifica?",
    raspuns: (
      <p>
        Da, până la termenul de depunere. Dacă te răzgândești, depui un nou
        Formular 230 și cel mai recent formular depus în termen este cel luat în
        calcul. După termen, alegerea făcută rămâne valabilă pentru anul
        respectiv.
      </p>
    ),
  },
  {
    intrebare: "Până când trebuie să depun?",
    raspuns: (
      <p>
        Formularul 230 se depune în fiecare an, până la 25 mai, pentru
        veniturile din anul anterior. Tu trebuie doar să îl completezi, cu
        datele tale și semnătura. Noi ne ocupăm de restul: îl depunem pentru
        tine, la termen.
      </p>
    ),
  },
];

export default async function Redirectioneaza35() {
  const cifre = await cifreSite();
  /*
    Ce document se poate descărca chiar acum.

    Caietul cere la 7.5 ca butoanele să rămână inactive până vin fișierele, și
    `DocumentDeDescarcat` desenează cardul altfel când n-are ce descărca. De
    aceea pagina întreabă ce există, nu presupune.
  */
  const gata = await documenteGata();
  const texte = await textelePaginilor();
  const an = await anulCurent();
  const bcr = CONTURI[0];

  return (
    <>
      <JsonLd
        date={jsonLdFir([
          { nume: "Redirecționează 3,5%", cale: RUTE.redirectionare35 },
        ])}
      />
      <AntetPagina
        scris="Un formular, o dată pe an"
        titlu="Redirecționează 3,5% din impozitul tău"
        subtitlu={texte["redirectionare.antet"]}
        poza={{
          cale: "/poze/2024/11/449597800_497189906214686_1996782188503194582_n.jpg",
          alt: "Mâna unui voluntar îi întinde o minge portocalie unei fetițe, pe o alee din tabără",
          legenda: "Tabăra RESPIRO",
        }}
        pozaMica={{
          cale: "/poze/2024/11/438814270_2663080130535965_2029375574315086726_n-766x1024.jpg",
          alt: "Copii și voluntari, la o masă plină cu hârtie creponată colorată, carioci și boluri, la un atelier creativ din tabără",
        }}
        butoane={
          <Buton href="#completeaza" marime="mare">
            Completează Formularul 230
            <Pictograma nume="sageata" className="size-5 rotate-90" />
          </Buton>
        }
      />

      {/* 7.2 — mesajul cheie, cu termenul-limită alături. Ies peste valul
          antetului, ca banda de cifre de pe prima pagină. */}
      {/* Fără `overflow-hidden`: cardurile de dedesubt sunt trase în sus
          intenționat, ca să iasă peste valul antetului. Cu el, secțiunea
          le reteza exact partea ieșită — primul rând de text apărea tăiat
          pe jumătate. */}
      <section className="relative bg-hartie pb-24 lg:pb-32">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative z-20 -mt-6 grid gap-5 sm:-mt-10 lg:-mt-16 lg:grid-cols-[1.6fr_1fr] lg:gap-6">
            <div className="granulatie relative overflow-hidden colt-a border border-hartie-umbra bg-hartie p-8 shadow-[0_34px_70px_-30px_rgba(247,79,34,0.5)] sm:p-10">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 -right-2 font-titlu text-[8rem] leading-none font-extrabold tracking-tight text-caramiziu-50 select-none sm:text-[10rem]"
              >
                3,5%
              </span>
              <p className="relative max-w-2xl font-titlu text-h4 leading-snug font-bold text-cerneala sm:text-h3">
                Redirecționarea nu te costă nimic. Impozitul pe venit îl
                plătești oricum, iar prin Formularul 230 alegi ca 3,5% din el să
                meargă la o asociație în care ai încredere.
              </p>
            </div>

            <div className="granulatie relative flex flex-col items-start gap-2 overflow-hidden colt-b bg-gradient-to-br from-caramiziu-700 via-caramiziu-800 to-caramiziu-900 p-8 text-hartie shadow-[0_30px_60px_-28px_rgba(247,79,34,0.9)]">
              <span
                aria-hidden="true"
                className="absolute -right-12 -bottom-16 size-48 rounded-full border-2 border-hartie/20"
              />
              <span className="relative font-titlu text-nota font-bold tracking-wider uppercase opacity-85">
                Termen-limită {an}
              </span>
              {/*
                Data e cea din lege, repetată și în întrebările frecvente din
                caiet: „Formularul 230 se depune în fiecare an, până la 25 mai”.
                Anul e cel curent, luat de pe server — nu îngheață la build.
              */}
              <span className="relative font-titlu text-[3.2rem] leading-none font-extrabold tracking-tight sm:text-[3.8rem]">
                25 mai
              </span>
              <span className="relative text-mic opacity-90">
                Pentru veniturile din anul anterior.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/*
        7.10 — completarea online a Formularului 230.

        Caietul o pune în „etapa 2, după validare juridică și securizare”, și
        adaugă că CNP-ul se cere doar dacă e strict necesar. Formular230.ro
        face exact asta ca serviciu, iar asociația are deja cont acolo: site-ul
        vechi îl încorpora cu același token. Așa datele omului nu trec prin
        site-ul nostru deloc.
      */}
      <Val culoare="text-tenta-miere" className={VAL_PESTE} />
      <section
        id="completeaza"
        className="granulatie relative scroll-mt-28 overflow-hidden bg-tenta-miere pt-6 pb-24 lg:pt-10 lg:pb-28"
      >
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <TitluSectiune
            scris="Fără drum la poștă"
            titlu="Completează formularul online"
            text="Îți scrii datele, semnezi pe ecran și apeși „Trimite”. Noi îl depunem la ANAF, în numele tău, înainte de termen."
          />
          <div className="mt-10">
            <Formular230
              linkDescarcare={
                gata.includes("formular-230") ? "/formular-230" : undefined
              }
            />
          </div>

          {/*
            Mesajul de siguranță a datelor, cerut explicit la 7.4 din caiet.
            Perioada de păstrare rămâne nescrisă până o hotărăște asociația.
          */}
          <p className="mt-8 flex items-start gap-4 colt-mic-b bg-turcoaz-50 px-5 py-4 text-corp text-turcoaz-900">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-turcoaz-600 text-hartie">
              <Pictograma nume="maini" className="size-5" />
            </span>
            <span className="pt-1.5">
              Datele tale sunt folosite doar pentru depunerea Formularului 230
              la ANAF, în numele tău. Nu le folosim în alt scop și nu le dăm
              nimănui.
            </span>
          </p>
        </div>
      </section>

      {/* 7.6 — De ce Asociația Teona Ariana */}
      <Val culoare="text-hartie" className={VAL_PESTE} />
      <section className="relative overflow-hidden bg-hartie pt-6 pb-24 lg:pt-10 lg:pb-32">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-7">
              <TitluSectiune
                scris="Unde ajung banii"
                titlu="De ce Asociația Teona Ariana"
              />
              <div className="mt-6 grid gap-4 text-amplu text-cerneala-moale">
                {/*
                  Cifrele din text vin din panou, prin locurile de completat.

                  Scrise de mână — „33 de tabere", „1.500 de participanți" —
                  se învecheau în ziua în care asociația trecea la a 34-a
                  tabără, fără să observe nimeni. Caietul cere ca ele să fie
                  „aceleași peste tot […] preluate automat din aceleași date".
                */}
                {paragrafe(
                  completeazaCifrele(texte["redirectionare.de-ce"], cifre),
                ).map((paragraf, i) => (
                  <p key={i}>{paragraf}</p>
                ))}
              </div>
            </div>
            <Fotografie
              cale="/poze/2024/11/462119250_122094741458569469_941841061673534153_n.jpg"
              alt="Copii, părinți și voluntari în tricouri albe, pe iarbă, în fața pensiunii din tabăra RESPIRO; câțiva copii fac cu mâna"
              legenda="Familii în tabără"
              umbra="miere"
              bloc="miere"
              colt="b"
              raport="aspect-[4/3]"
              dimensiuni="(min-width: 1024px) 480px, 92vw"
              className="mx-auto w-full max-w-xl lg:col-span-5 lg:max-w-none"
            />
          </div>

          <div className="relative mt-16 colt-a border border-hartie-umbra bg-hartie px-5 py-10 shadow-[0_34px_70px_-30px_rgba(247,79,34,0.45)] lg:mt-20 lg:px-12 lg:py-12">
            <Decor
              semn="unda"
              className="absolute top-4 right-6 size-8 text-miere-300 lg:size-10"
            />
            <Decor
              semn="stea"
              className="absolute bottom-4 left-6 size-6 text-caramiziu-200 lg:size-8"
            />
            <h3 className="sr-only">Rezultatele noastre</h3>
            <Cifre cifre={cifre} />
          </div>
        </div>
      </section>

      {/* 7.7 */}
      <Val culoare="text-hartie" className={VAL_PESTE} />
      <JsonLd date={jsonLdIntrebari(INTREBARI)} />
      <Intrebari
        scris="Pe scurt"
        poza={{
          cale: "/poze/2024/11/386090253_3250740235223267_8748916196061085905_n.jpg",
          alt: "Fete și femei la o masă cu prăjituri, sub pergola de lemn a pensiunii, în tabără",
          legenda: "La masă, în tabără",
        }}
        intrebari={INTREBARI}
      />

      {/* 7.8 — datele asociației */}
      <Val culoare="text-hartie-calda" className={VAL_PESTE} />
      <section className="granulatie relative overflow-hidden bg-hartie-calda pt-6 pb-24 lg:pt-10 lg:pb-32">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <Decor
            semn="soare"
            className="pluteste-lent absolute top-12 right-[5%] size-9 text-miere-300 lg:size-12 hidden opacity-50 md:block"
          />
        </div>
        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <TitluSectiune
            scris="Pentru Formularul 230"
            titlu="Datele asociației"
          />

          <div className="mt-10 grid gap-3">
            <DeCopiat eticheta="Denumire" valoare={ASOCIATIA.denumireLegala} />
            <DeCopiat
              eticheta="CIF"
              valoare={ASOCIATIA.cif}
              culoare="miere"
              colt="b"
            />
            <DeCopiat
              eticheta={`IBAN ${bcr.banca} (${bcr.moneda})`}
              valoare={bcr.iban}
              deCopiat={bcr.iban.replace(/\s/g, "")}
              culoare="turcoaz"
            />
          </div>

          <p className="mt-8 text-mic text-cerneala-moale">
            Ai întrebări? Scrie-ne la{" "}
            <a
              href={`mailto:${EMAIL.contact}`}
              className="font-titlu font-semibold text-caramiziu-700 underline-offset-4 hover:underline"
            >
              {EMAIL.contact}
            </a>{" "}
            sau sună-ne la{" "}
            <a
              href={`tel:${TELEFON_PRINCIPAL.apel}`}
              className="font-titlu font-semibold text-caramiziu-700 underline-offset-4 hover:underline"
            >
              {TELEFON_PRINCIPAL.afisat}
            </a>
            . Pentru firme, vezi{" "}
            <Link
              href={RUTE.directionare20}
              className="font-titlu font-semibold text-caramiziu-700 underline-offset-4 hover:underline"
            >
              Direcționează 20%
            </Link>
            .
          </p>
        </div>
      </section>

      {/* 7.9 — „Butoanele Donează și Devino voluntar”. */}
      <IndemnFinal
        peste
        butoane="doua"
        titlu="Mulțumim că ai ales să fii alături de copiii noștri"
      />
    </>
  );
}
