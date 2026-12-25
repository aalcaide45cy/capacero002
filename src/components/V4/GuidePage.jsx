import React, { useEffect, useRef } from 'react';
import NewsletterFields from './NewsletterFields';
import V4CircuitBackground from './V4CircuitBackground';
import V4Footer from './V4Footer';
import { GUIDE_LINK_SOURCE as SOURCE, POPUP_COPY } from '../../utils/newsletterCopy';
import { initAnalyticsSession } from '../../utils/analytics';
import { onConsentChange } from '../../utils/cookieConsent';
import { countSignup } from '../../utils/signupStats';

// Recuento anónimo de la visita. El id nace al abrir la página y no se guarda en ningún sitio del dispositivo.
const VISIT = {
  id: [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join(''),
  video: new URLSearchParams(window.location.search).get('v') || '',
  net: new URLSearchParams(window.location.search).get('r') || '',
  ref: document.referrer,
};
const tell = (step) => fetch('/newsletter/visita', {
  method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...VISIT, step }),
}).catch(() => { /* contar nunca estorba a quien pide la guía */ });

/** /guia?v=ID_DEL_VIDEO: enlace directo a la guía para los vídeos de YouTube. /guia?r=ig (fb, tiktok, yt): el de los mensajes privados. El formulario ya está abierto, sin pasos previos. */
export default function GuidePage() {
  const typed = useRef(false);
  const onInput = () => { if (!typed.current) { typed.current = true; tell('fill'); } };

  useEffect(() => { tell('view'); }, []);

  useEffect(() => {
    initAnalyticsSession();
    // Al llegar ya se ve el formulario. Si aún no ha respondido al aviso de cookies, se cuenta cuando las acepte.
    const count = () => countSignup(SOURCE, 'open');
    count();
    return onConsentChange(count);
  }, []);

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <V4CircuitBackground />
      <main className="relative z-10 flex-1 w-full max-w-lg mx-auto px-4 pt-5 pb-10 sm:pt-12">
        <a href="/" className="inline-flex items-center gap-2.5 text-sm font-extrabold">
          <img src="/logo-emblem.webp" alt="" width="36" height="36" className="w-9 h-9 rounded-lg" />
          Capa Cero 3D
        </a>
        <div className="mt-4 p-5 sm:p-7 rounded-2xl newsletter-glow text-left">
          <div className="flex items-center gap-4 sm:gap-6">
            <img src="/guia/portada.webp" width="108" height="153" alt="Portada de la guía «¿Por qué ha fallado?»" className="w-[92px] sm:w-[108px] h-auto shrink-0 rounded-md shadow-lg shadow-black/50 -rotate-3" />
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold leading-snug">{POPUP_COPY.title}</h1>
              <p className="mt-2 text-base text-zinc-200 leading-relaxed">{POPUP_COPY.text}</p>
            </div>
          </div>
          <p className="mt-5 mb-3 text-sm text-zinc-300">{POPUP_COPY.form}</p>
          <div onInput={onInput}>
            <NewsletterFields source={SOURCE} button={POPUP_COPY.submit} goal={POPUP_COPY.done} visit={VISIT} compact />
          </div>
        </div>
      </main>
      <div className="relative z-10"><V4Footer /></div>
    </div>
  );
}
