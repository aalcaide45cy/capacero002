import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import NewsletterFields from './NewsletterFields';
import { GUIDE_SOURCE as SOURCE, POPUP_COPY } from '../../utils/newsletterCopy';
import { popupAllowed, popupDue, restPopup } from '../../utils/newsletterPopup';
import { getConsent } from '../../utils/cookieConsent';
import { trackEvent } from '../../utils/analytics';
import { countSignup } from '../../utils/signupStats';

const inView = (el) => {
  const r = el.getBoundingClientRect();
  return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
};
// Las normas de YouTube no dejan tapar el reproductor, y con la línea del buscador a la vista la ventana sobra.
const covered = () => [...document.querySelectorAll('iframe[src*="youtube"], #newsletter')].some(inView);

/** Ventana pequeña, abajo, que no bloquea la página. `paused`: hay otra ventana abierta. */
export default function NewsletterPopup({ paused = false }) {
  const [phase, setPhase] = useState('waiting'); // 'waiting' | 'problem' | 'form' | 'closed'
  const [hidden, setHidden] = useState(false);
  const seconds = useRef(0);
  const visible = phase === 'problem' || phase === 'form';

  useEffect(() => {
    if (phase !== 'waiting' || !popupAllowed()) return undefined;
    const timer = setInterval(() => {
      if (document.hidden) return;
      seconds.current += 1;
      const page = document.documentElement;
      const scrolled = window.scrollY / Math.max(1, page.scrollHeight - window.innerHeight);
      // Sin respuesta al aviso de cookies no sale: nunca los dos a la vez.
      if (paused || !getConsent() || !popupDue(seconds.current, scrolled) || covered() || !popupAllowed()) return;
      restPopup();
      setPhase('problem');
      trackEvent('newsletter_popup');
      countSignup(SOURCE, 'view');
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, paused]);

  const close = () => { countSignup(SOURCE, 'close'); setPhase('closed'); };

  useEffect(() => {
    if (!visible) return undefined;
    const check = () => setHidden(covered());
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible]);

  if (!visible || hidden || paused) return null;

  return (
    <div
      role="dialog"
      aria-labelledby="newsletter-popup-title"
      className="fixed z-50 inset-x-3 bottom-3 sm:inset-x-auto sm:left-6 sm:bottom-6 sm:w-[380px] max-h-[80vh] overflow-y-auto p-5 rounded-2xl newsletter-glow text-left"
    >
      <button type="button" onClick={close} aria-label="Cerrar" className="absolute top-2 right-2 w-11 h-11 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white cursor-pointer">
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
      <h2 id="newsletter-popup-title" className="pr-10 text-lg font-extrabold text-white leading-snug">{POPUP_COPY.title}</h2>
      {phase === 'problem' ? (
        <>
          <div className="mt-3 flex items-center gap-4">
            <img src="/guia/portada.webp" width="72" height="102" alt="" className="shrink-0 rounded-md shadow-lg shadow-black/50 -rotate-3" />
            <p className="text-base text-zinc-200 leading-relaxed">{POPUP_COPY.text}</p>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button type="button" onClick={() => { countSignup(SOURCE, 'open'); setPhase('form'); }} className="flex-1 bg-[#2575c4] hover:bg-[#2f86dc] text-white text-base font-bold rounded-xl px-5 py-3 transition-colors cursor-pointer">{POPUP_COPY.button}</button>
            <button type="button" onClick={close} className="px-4 py-3 text-sm text-zinc-300 hover:text-white cursor-pointer">{POPUP_COPY.dismiss}</button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-zinc-300 leading-relaxed">{POPUP_COPY.form}</p>
          <div className="mt-4"><NewsletterFields source={SOURCE} button={POPUP_COPY.submit} goal={POPUP_COPY.done} compact /></div>
        </>
      )}
    </div>
  );
}
