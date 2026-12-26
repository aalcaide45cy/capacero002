import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { trackEvent } from '../../utils/analytics';
import { CONSENT_COPY } from '../../utils/newsletterCopy';
import { stopPopup } from '../../utils/newsletterPopup';
import { countSignup } from '../../utils/signupStats';
import { hasConsent } from '../../utils/cookieConsent';
import { newTrailId, startTrail } from '../../utils/webTrail';
import { useEmailHint } from '../EmailHint';

const ERRORS = {
  400: 'Revisa el nombre y el correo, y marca la casilla de consentimiento.',
  429: 'Demasiados intentos. Prueba de nuevo dentro de una hora.',
};

// La suma está desactivada para no cansar a la gente. Para recuperarla basta con ponerlo en true.
const ASK_SUM = false;
// El servidor descarta lo que llega antes de este tiempo: así envían los robots. A quien rellena muy rápido se le espera, sin avisos.
const MIN_MS = 2000;

/** Alta en la newsletter. La suscripción no cuenta hasta que se confirma desde el email que recibe la persona. */
export default function NewsletterFields({ source, hook, button = 'Apúntame', goal = 'para terminar', compact = false, visit, campaign }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [answer, setAnswer] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'sending' | 'done'
  const [error, setError] = useState('');

  const { hint, leave, stop } = useEmailHint(email, setEmail);

  const openedAt = useRef(performance.now());

  // Misma suma sencilla que en el formulario de colaboraciones.
  const sum = useMemo(() => ({ a: Math.floor(Math.random() * 8) + 2, b: Math.floor(Math.random() * 8) + 1 }), []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (stop()) return;
    if (ASK_SUM && Number(answer) !== sum.a + sum.b) { setError('La suma no es correcta. Inténtalo de nuevo.'); return; }
    setError('');
    setStatus('sending');
    const trail = newTrailId();
    try {
      const wait = MIN_MS - (performance.now() - openedAt.current);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const res = await fetch('/newsletter/alta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, consent, tracking: consent, website, source, hook, visit, campaign, trail, counted: hasConsent(), elapsed: Math.ceil(performance.now() - openedAt.current) }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        const why = res.status === 400 && (await res.json().catch(() => null))?.error;
        setError(why === 'email' ? 'Ese email no existe. Revisa lo que va detrás de la @.' : ERRORS[res.status] || 'No hemos podido enviarte el correo. Inténtalo en unos minutos.');
        setStatus('idle');
        return;
      }
      setStatus('done');
      countSignup(source, 'sent', hook);
      stopPopup();
      startTrail(trail);
      trackEvent('newsletter_signup');
    } catch {
      setError('No hay conexión. Inténtalo de nuevo.');
      setStatus('idle');
    }
  };

  if (status === 'done') {
    return (
      <div role="status" className="space-y-3">
        <div className="flex items-start gap-3 text-sm text-zinc-200">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
          <p>Te hemos enviado un email a <strong className="text-white break-all">{email}</strong>. Ábrelo y pulsa el botón {goal}.</p>
        </div>
        <p className="flex items-center gap-3 rounded-xl border-2 border-amber-400 bg-amber-400/15 px-4 py-3 text-base font-bold text-amber-200">
          <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" aria-hidden="true" />
          <span>¿No te llega? Mira en la carpeta de spam.</span>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} onInput={() => countSignup(source, 'fill', hook)} className="space-y-3">
      <div className="hidden" aria-hidden="true">
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>
      <div className={`flex flex-col gap-2.5 ${compact ? '' : 'sm:flex-row'}`}>
        <input
          type="text"
          required
          maxLength={80}
          autoComplete="given-name"
          aria-label="Tu nombre"
          placeholder="Tu nombre"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 text-white text-base rounded-xl px-4 py-3 focus:border-cyan-400 focus:outline-none"
        />
        <input
          type="email"
          required
          maxLength={200}
          autoComplete="email"
          aria-label="Tu correo electrónico"
          placeholder="tu@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={leave}
          className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 text-white text-base rounded-xl px-4 py-3 focus:border-cyan-400 focus:outline-none"
        />
      </div>
      {hint}
      <label className="flex items-start gap-2.5 text-sm text-zinc-300 cursor-pointer">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 shrink-0 accent-cyan-500" />
        <span>{CONSENT_COPY.split('política')[0]}<a href="/politica-privacidad#newsletter" className="underline hover:text-cyan-300">política de privacidad</a></span>
      </label>
      <div className={`flex flex-wrap items-center gap-3 ${ASK_SUM ? 'justify-between' : ''}`}>
        {ASK_SUM && (
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>¿Cuánto es <strong className="text-white">{sum.a} + {sum.b}</strong>?</span>
            <input type="text" inputMode="numeric" autoComplete="off" required maxLength={2} placeholder="?" value={answer} onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ''))} className="w-14 bg-zinc-950 border border-zinc-700 text-white text-center text-base font-bold rounded-lg px-2 py-2 focus:border-cyan-400 focus:outline-none" />
          </label>
        )}
        <button type="submit" disabled={status === 'sending'} className={`bg-[#2575c4] hover:bg-[#2f86dc] text-white font-bold rounded-xl px-6 py-3 transition-colors cursor-pointer disabled:opacity-60 ${ASK_SUM ? 'text-sm' : 'w-full text-base'}`}>
          {status === 'sending' ? 'Enviando…' : button}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
