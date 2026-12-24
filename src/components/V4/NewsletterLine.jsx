import React, { useEffect, useRef, useState } from 'react';
import { Mail, X } from 'lucide-react';
import NewsletterFields from './NewsletterFields';
import { LINE_COPY } from '../../utils/newsletterCopy';
import { visitHook } from '../../utils/newsletterHooks';
import { countSignup } from '../../utils/signupStats';
import { onConsentChange } from '../../utils/cookieConsent';

const SOURCE = 'web: portada';

const linked = () => window.location.hash === '#newsletter';

/** Línea fina bajo el buscador, siempre a la vista, que se abre al pulsarla. Con /#newsletter llega ya abierta. */
export default function NewsletterLine() {
  const [open, setOpen] = useState(linked);
  const [hook] = useState(visitHook);
  const box = useRef(null);

  // La portada se pinta después de cargar la página, así que el salto a /#newsletter se hace a mano.
  useEffect(() => {
    if (linked()) document.getElementById('newsletter')?.scrollIntoView({ block: 'center' });
  }, []);

  // Se cuenta cuando se ve de verdad en pantalla, o al aceptar las cookies si ya estaba a la vista.
  useEffect(() => {
    let seen = false;
    const count = () => { if (seen) countSignup(SOURCE, open ? 'open' : 'view', hook); };
    const observer = new IntersectionObserver(([e]) => { seen = e.isIntersecting; count(); }, { threshold: 0.5 });
    observer.observe(box.current);
    const stop = onConsentChange(count);
    return () => { observer.disconnect(); stop(); };
  }, [open, hook]);

  return (
    <section ref={box} id="newsletter" aria-label="Newsletter" className={`newsletter-glow mt-4 mx-auto text-left ${open ? 'rounded-2xl' : 'w-full sm:w-fit rounded-full'}`}>
      {open ? (
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">{hook}</h2>
              <p className="text-sm text-zinc-300">{LINE_COPY.text}</p>
            </div>
            <button type="button" onClick={() => { countSignup(SOURCE, 'close', hook); setOpen(false); }} aria-label="Cerrar" className="-mt-2 -mr-2 w-11 h-11 shrink-0 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <NewsletterFields source={SOURCE} hook={hook} />
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-expanded="false" className="w-full min-h-11 pl-4 pr-1.5 py-1.5 flex items-center gap-2.5 max-[400px]:pl-3 max-[400px]:gap-2 text-left text-[13px] sm:text-sm text-zinc-100 cursor-pointer">
          <Mail className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
          <span className="flex-1 leading-tight">
            <strong className="text-white">{hook}{hook.endsWith('?') ? '' : '.'}</strong> {LINE_COPY.line}
          </span>
          <span className="shrink-0 rounded-full bg-[#2575c4] px-4 max-[400px]:px-3 py-2 text-[13px] font-bold text-white">{LINE_COPY.button}</span>
        </button>
      )}
    </section>
  );
}
