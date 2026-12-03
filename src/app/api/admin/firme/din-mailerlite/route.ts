import { limitaDeRata, raspuns, sesiuneExpirata, trimiteLa } from "@/lib/api";
import { arePermisiune, cineEsteConectat } from "@/lib/admin";
import { areBazaDeDate } from "@/lib/baza";
import { adaugaLead, scrieInteractiune } from "@/lib/crm";
import { abonatiiGrupului } from "@/lib/email/mailerlite";
import { domeniuPublic, domeniul } from "@/lib/spam";

/**
 * Firmele din lista „firme” din MailerLite → fișe în Firme / Sponsori.
 *
 * Cerut pe 3 decembrie 2026: asociația a încărcat adresele firmelor în
 * MailerLite (lista de buletin), iar în CRM nu apăreau, deci nu le putea
 * scrie una câte una și nu le vedea stadiul. Butonul se poate apăsa oricând:
 * o adresă care are deja fișă e sărită (`adaugaLead` caută după e-mail), iar
 * una care a spus „nu” se naște deja oprită. Nu pleacă niciun e-mail de aici.
 */
export async function POST(cerere: Request) {
  const prea = limitaDeRata(cerere, { cheie: "admin-firme-din-mailerlite", maxim: 10, fereastraMs: 60 * 60 * 1000 });
  if (prea) return prea;
  if (!(await arePermisiune("/admin/firme"))) return sesiuneExpirata();
  if (!areBazaDeDate()) return raspuns("Nu există bază de date.", 503);
  const grup = process.env.MAILERLITE_GROUP_FIRME?.trim();
  if (!grup) return trimiteLa("/admin/firme?sincron=fara-lista");

  let lista;
  try {
    lista = await abonatiiGrupului(grup, 5000);
  } catch {
    return trimiteLa("/admin/firme?sincron=mut");
  }

  const cine = await cineEsteConectat();
  let noi = 0;
  let erau = 0;
  let ratate = 0;
  for (const a of lista) {
    const denumire = a.firma || numeDinAdresa(a.email);
    try {
      const r = await adaugaLead({
        cui: null,
        denumire,
        persoana: a.nume || `Echipa ${denumire}`,
        email: a.email,
        telefon: a.telefon ?? null,
        nota: "Adusă din lista de firme din MailerLite.",
      });
      if (r.eraDeja) {
        erau++;
        continue;
      }
      noi++;
      await scrieInteractiune({
        firmaId: r.id,
        fel: "notita",
        rezumat: "Adusă din lista de firme din MailerLite.",
        scrisDe: cine?.nume,
      }).catch(() => false);
    } catch {
      ratate++;
    }
  }
  const q = new URLSearchParams({ sincron: "gata", noi: String(noi), erau: String(erau) });
  if (ratate) q.set("ratateSincron", String(ratate));
  return trimiteLa(`/admin/firme?${q}`);
}

/**
 * Un nume de pus pe fișă când MailerLite n-are numele firmei:
 * „office@jadent-studio.ro” → „Jadent Studio”; la Gmail, Yahoo & co. numele
 * domeniului n-ar spune nimic, deci se ia partea dinainte de @.
 */
function numeDinAdresa(email: string): string {
  const d = domeniul(email);
  const baza = domeniuPublic(d) ? email.split("@")[0] : d.split(".").slice(0, -1).join(" ") || d;
  const curat = baza.replace(/[._\-+]+/g, " ").replace(/\d+/g, " ").trim() || email;
  return curat.replace(/\s+/g, " ").replace(/(^|\s)\p{L}/gu, (x) => x.toUpperCase()).slice(0, 200);
}

export const GET = () => raspuns("Metodă nepermisă.", 405);
