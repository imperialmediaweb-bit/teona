"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";

/**
 * „Adu firmele din MailerLite”: pune în Firme / Sponsori fiecare adresă din
 * lista de firme din MailerLite care n-are încă fișă. Durează câteva secunde
 * la sute de adrese, deci butonul spune că lucrează, ca să nu fie apăsat de
 * două ori.
 */
export default function SincronMailerLite() {
  const [lucreaza, setLucreaza] = useState(false);
  return (
    <form method="post" action="/api/admin/firme/din-mailerlite" onSubmit={() => setLucreaza(true)}>
      <button
        type="submit"
        disabled={lucreaza}
        title="Pune aici firmele din lista de firme din MailerLite care nu sunt încă în platformă. Cele care sunt deja nu se dublează."
        className="inline-flex h-10 items-center gap-2 rounded-full border border-cerneala/15 bg-hartie px-5 font-titlu text-[14px] font-bold whitespace-nowrap text-cerneala transition-colors duration-150 hover:border-caramiziu-500 hover:text-caramiziu-700 disabled:opacity-60"
      >
        <RefreshCw className={`size-4 ${lucreaza ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
        {lucreaza ? "Se aduc firmele…" : "Adu firmele din MailerLite"}
      </button>
    </form>
  );
}
