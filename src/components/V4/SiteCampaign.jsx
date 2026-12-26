import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import NewsletterFields from './NewsletterFields';
import NewsletterPopup from './NewsletterPopup';
import { CAMPAIGN_FORM_TITLE, POPUP_COPY } from '../../utils/newsletterCopy';
import { covered, popupAllowed } from '../../utils/newsletterPopup';
import { getConsent, hasConsent } from '../../utils/cookieConsent';
import { trackEvent } from '../../utils/analytics';
import { countSignup } from '../../utils/signupStats';

const SEEN = 'capacero_avisos';
const stored = (store, key) => { try { return JSON.parse(store.getItem(key)); } catch { return null; } };
const preview = () => new URLSearchParams(window.location.search).get('aviso');
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Solo desde el panel: «prueba» es lo que hay ahora mismo en el compositor; un número, una campaña guardada (pide sesión). */
async function previewed(id, M) {
  const raw = id === 'prueba' ? stored(sessionStorage, 'capacero_aviso_prueba') : await fetch(`/admin/campaigns/data?id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null));
  return raw?.design ? { id: null, design: M.cleanDesign(raw.design), rules: M.cleanRules(raw.rules) } : null;
}

/** Con las fotos ya cargadas, para que entre completa. Si tardan, sale igualmente. */
const ready = (design, loadFonts) => {
  const pics = [design.card.bg.type === 'imagen' && design.card.bg.src, ...design.items.map((i) => i.type === 'imagen' && i.src)].filter(Boolean);
  return Promise.race([Promise.all([loadFonts(design), ...pics.map((src) => { const i = new Image(); i.src = src; return i.decode().catch(() => {}); })]), wait(2500)]);
};

// El formulario se abre en el mismo lado de la pantalla en el que estaba la campaña.
const formSide = (pos) => `${/arriba/.test(pos) ? 'items-start' : /abajo/.test(pos) ? 'items-end' : 'items-center'} ${/izq/.test(pos) ? 'sm:justify-start' : /der/.test(pos) ? 'sm:justify-end' : 'sm:justify-center'} justify-center`;

/**
 * La campaña activa de /admin/campaigns, o la ventana de la guía si no hay ninguna activa: nunca las dos.
 * `paused`: hay otra ventana abierta. `page`: 'portada' o 'video'.
 */
export default function SiteCampaign({ paused = false, page = 'portada' }) {
  const [pick, setPick] = useState(null); // null: preguntando · 'guia': no hay, va la ventana de la guía · 'nada' · { id, design, rules, R }
  const [phase, setPhase] = useState('waiting'); // 'waiting' | 'open' | 'form' | 'closed'
  const [hidden, setHidden] = useState(false);
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const spot = useRef(null);
  const air = useRef(null);
  const form = useRef(null);
  const moved = useRef(false);
  const test = preview();
  const live = typeof pick === 'object' ? pick : null;

  const count = useCallback((step) => {
    if (!pick?.id || !hasConsent()) return;
    fetch('/avisos/cuenta', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pick.id, step, device: pick.device }) }).catch(() => {});
  }, [pick]);

  useEffect(() => {
    let off = false;
    (async () => {
      const { list = [], guide } = test ? {} : await fetch('/avisos/activos', { signal: AbortSignal.timeout(6000) }).then((r) => r.json());
      // Con una campaña activa la ventana no sale nunca, aunque a esta visita no le toque la campaña (pedido por Alfonso).
      const none = test || list.length || guide?.[window.innerWidth < 640 ? 'm' : 'd'] === false ? 'nada' : 'guia'; // el corte de MOBILE_MAX, sin cargar el dibujo
      if (!test && !list.length) return none;
      const [M, R] = await Promise.all([import('../../campaign/model.js'), import('../../campaign/render.js')]);
      const device = R.deviceFor(window.innerWidth);
      const c = test ? await previewed(test, M) : M.chooseCampaign(list, { device, page, signed: !popupAllowed() && !stored(localStorage, 'capacero_panel'), seen: stored(localStorage, SEEN) || {} });
      if (!c) return none;
      await ready(c.design, R.loadFonts);
      return { ...c, R, device };
    })().catch(() => 'nada').then((c) => { if (!off) setPick(c); }); // sin respuesta no se sabe si está apagada, y tampoco se podrían apuntar
    return () => { off = true; };
  }, [test, page]);

  // Cuándo sale. Nunca a la vez que el aviso de cookies, otra ventana o un vídeo.
  useEffect(() => {
    if (!live || phase !== 'waiting') return undefined;
    let seconds = 0, leaving = false;
    const { when, wait: after, scroll } = pick.rules;
    const due = () => {
      if (test) return true;
      if (when === 'bajar') { const all = document.documentElement.scrollHeight - window.innerHeight; return all > 0 && window.scrollY / all >= scroll / 100; }
      if (when === 'salir') return leaving || (seconds >= 20 && matchMedia('(hover: none)').matches);
      return seconds >= after;
    };
    const look = () => {
      if (!due() || paused || document.hidden || (!test && (!getConsent() || covered()))) return;
      setPhase('open');
    };
    const timer = setInterval(() => { if (!document.hidden) seconds += 0.5; look(); }, 500);
    const out = (e) => { if (!e.relatedTarget && e.clientY <= 0) { leaving = true; look(); } };
    document.addEventListener('mouseout', out);
    look();
    return () => { clearInterval(timer); document.removeEventListener('mouseout', out); };
  }, [pick, phase, paused, test]);

  const showing = phase === 'open' || phase === 'form';
  useEffect(() => {
    if (phase !== 'open' || !pick.id) return;
    count('view');
    trackEvent('campaign_view');
    try { localStorage.setItem(SEEN, JSON.stringify({ ...stored(localStorage, SEEN), [pick.id]: Date.now() })); } catch { /* sin almacenamiento sale en cada visita */ }
  }, [phase, pick, count]);

  const close = useCallback(() => { count('close'); setPhase('closed'); }, [count]);
  const act = useCallback((a) => {
    if (a.type === 'cerrar') { close(); return; }
    count('click');
    if (a.type === 'url') { if (a.url) window.location.assign(a.url); return; }
    countSignup('web: campaña', 'open');
    setPhase('form');
  }, [close, count]);

  const pos = live ? pick.design.win.pos[pick.R.deviceFor(size.w)] : '';
  const cover = live ? pick.R.covers(pos) : false;

  useEffect(() => {
    if (!showing) return undefined;
    // Las que tapan toda la página ya lo hacen a propósito; las demás se apartan si debajo pasa un vídeo.
    const check = () => setHidden(!cover && !test && covered());
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    // En el móvil, la barra del navegador cambia el alto al bajar: eso no la redibuja.
    const onSize = () => setSize((s) => (s.w === window.innerWidth && Math.abs(s.h - window.innerHeight) < 130 ? s : { w: window.innerWidth, h: window.innerHeight }));
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', onSize);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('scroll', check); window.removeEventListener('resize', onSize); window.removeEventListener('keydown', onKey); };
  }, [showing, cover, close, test]);

  const visible = showing && !hidden && !paused;
  useEffect(() => {
    if (!visible || phase !== 'open') return undefined;
    const { design, rules, R } = pick, box = spot.current;
    const { host, place } = R.renderCampaign(design, R.deviceFor(size.w), { vw: size.w, vh: size.h, act, close, press: rules.whole ? () => act(rules.act) : null, quiet: moved.current });
    Object.assign(host.style, { position: 'fixed', zIndex: 60 }, place.css);
    box.append(host);
    if (cover) box.focus({ preventScroll: true }); // el tabulador sigue por los botones de la campaña
    const stop = moved.current ? () => {} : R.startParticles(design.win.particles, air.current, R.particleColors(design));
    moved.current = true; // al redibujar por girar el móvil no repite la entrada
    return () => { stop(); host.remove(); };
  }, [visible, phase, pick, size, act, close, cover]);

  useEffect(() => { if (phase === 'form' && matchMedia('(hover: hover)').matches) form.current?.querySelector('input[autocomplete="given-name"]')?.focus({ preventScroll: true }); }, [phase]);

  if (!live) return pick === 'nada' ? null : <NewsletterPopup paused={paused || pick === null} />;
  if (!visible) return null;
  const { win } = pick.design;
  return (
    <div role="dialog" aria-label={phase === 'form' ? CAMPAIGN_FORM_TITLE : 'Aviso'}>
      {(win.dim > 0 || win.blur || cover) && <div onClick={phase === 'form' ? undefined : close} aria-hidden="true" className="fixed inset-0 z-[59] animate-[campaign-fade_.4s]" style={{ background: `rgba(0,0,0,${win.dim / 100})`, backdropFilter: win.blur ? 'blur(7px)' : undefined, pointerEvents: cover ? 'auto' : 'none' }} />}
      <div ref={spot} tabIndex={-1} className="outline-none" />
      {phase === 'form' && (
        <div className={`fixed inset-0 z-[60] p-3 sm:p-6 flex pointer-events-none ${formSide(pos)}`}>
          <div ref={form} className="pointer-events-auto relative w-full sm:w-[400px] max-h-full overflow-y-auto p-5 rounded-2xl newsletter-glow text-left">
            <button type="button" onClick={close} aria-label="Cerrar" className="absolute top-2 right-2 w-11 h-11 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white cursor-pointer"><X className="w-5 h-5" aria-hidden="true" /></button>
            <h2 className="pr-10 text-lg font-extrabold text-white leading-snug">{CAMPAIGN_FORM_TITLE}</h2>
            <div className="mt-3 flex items-center gap-4">
              <img src="/guia/portada.webp" width="52" height="74" alt="" className="shrink-0 rounded shadow-lg shadow-black/50" />
              <p className="text-sm text-zinc-300 leading-relaxed">{POPUP_COPY.form}</p>
            </div>
            <div className="mt-4"><NewsletterFields source="web: campaña" button={POPUP_COPY.submit} goal={POPUP_COPY.done} campaign={{ id: pick.id, device: pick.device }} compact /></div>
          </div>
        </div>
      )}
      <div ref={air} aria-hidden="true" className="fixed inset-0 z-[61] pointer-events-none" />
    </div>
  );
}
