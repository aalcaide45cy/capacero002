import React, { useEffect, useMemo, useState } from 'react';
import { Mail, CheckCircle2, ShieldCheck } from 'lucide-react';
import { trackEvent } from '../../utils/analytics';

const ERRORS = {
  400: 'Revisa el nombre y el correo, y marca la casilla de consentimiento.',
  429: 'Demasiados intentos. Prueba de nuevo dentro de una hora.',
};

/** Alta en la newsletter. La suscripción no cuenta hasta que se confirma desde el email que recibe la persona. */
export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [answer, setAnswer] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'sending' | 'done'
  const [error, setError] = useState('');

  // Misma suma sencilla que en el formulario de colaboraciones.
  const sum = useMemo(() => ({ a: Math.floor(Math.random() * 8) + 2, b: Math.floor(Math.random() * 8) + 1 }), []);

  // El pie se pinta después de cargar la página, así que el salto a /#newsletter se hace a mano.
  useEffect(() => {
    if (window.location.hash === '#newsletter') document.getElementById('newsletter')?.scrollIntoView();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (Number(answer) !== sum.a + sum.b) { setError('La suma no es correcta. Inténtalo de nuevo.'); return; }
    setError('');
    setStatus('sending');
    try {
      const res = await fetch('/newsletter/alta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, consent, website, source: window.location.pathname.startsWith('/video/') ? 'web: página de vídeo' : 'web: portada' }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        setError(ERRORS[res.status] || 'No hemos podido enviarte el correo. Inténtalo en unos minutos.');
        setStatus('idle');
        return;
      }
      setStatus('done');
      trackEvent('newsletter_signup');
    } catch {
      setError('No hay conexión. Inténtalo de nuevo.');
      setStatus('idle');
    }
  };

  return (
    <section id="newsletter" aria-labelledby="newsletter-title" className="relative z-10 max-w-7xl mx-auto mb-10 p-5 sm:p-7 rounded-2xl bg-zinc-900 border border-zinc-800 text-left scroll-mt-24">
      <div className="grid gap-5 md:grid-cols-2 md:gap-10 md:items-center">
        <div>
          <h2 id="newsletter-title" className="text-lg sm:text-xl font-extrabold text-white flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Recibe los nuevos tutoriales por email</span>
          </h2>
          <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
            Vídeos, trucos de Bambu Studio y Fusion 360 y modelos nuevos. Te das de baja cuando quieras.
          </p>
        </div>

        {status === 'done' ? (
          <div role="status" className="flex items-start gap-3 text-sm text-zinc-200">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
            <p>Te hemos enviado un email a <strong className="text-white break-all">{email}</strong>. Ábrelo y confirma para terminar. Si no lo ves, mira en spam.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="hidden" aria-hidden="true">
              <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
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
                className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 text-white text-base rounded-xl px-4 py-3 focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <label className="flex items-start gap-2.5 text-sm text-zinc-300 cursor-pointer">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 w-4 h-4 shrink-0 accent-cyan-500" />
              <span>Acepto recibir emails de Capa Cero 3D y que se mida si los abro, según la <a href="/politica-privacidad#newsletter" className="underline hover:text-cyan-300">política de privacidad</a>.</span>
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>¿Cuánto es <strong className="text-white">{sum.a} + {sum.b}</strong>?</span>
                <input type="text" inputMode="numeric" autoComplete="off" required maxLength={2} placeholder="?" value={answer} onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ''))} className="w-14 bg-zinc-950 border border-zinc-700 text-white text-center text-base font-bold rounded-lg px-2 py-2 focus:border-cyan-400 focus:outline-none" />
              </label>
              <button type="submit" disabled={status === 'sending'} className="bg-[#2575c4] hover:bg-[#2f86dc] text-white text-sm font-bold rounded-xl px-6 py-3 transition-colors cursor-pointer disabled:opacity-60">
                {status === 'sending' ? 'Enviando…' : 'Suscribirme'}
              </button>
            </div>
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
