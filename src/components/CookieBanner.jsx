import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cookie } from 'lucide-react';
import { getConsent, onOpenCookieSettings, setConsent } from '../utils/cookieConsent';

// Mismo estilo para los dos botones: rechazar debe ser tan fácil y visible como aceptar (guía de cookies de la AEPD)
const BUTTON = 'flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors active:scale-95 cursor-pointer';

// La política se tiene que poder leer antes de decidir: allí el aviso es una franja abajo y no bloquea nada.
const isPolicy = () => window.location.pathname.startsWith('/politica-privacidad');

/** Hasta que se elige (aceptar o rechazar), la página queda oscurecida, sin scroll y sin poder pulsarse. */
export default function CookieBanner() {
    const [showBanner, setShowBanner] = useState(false);
    const box = useRef(null);
    const blocks = showBanner && !isPolicy();

    useEffect(() => {
        // El teleprompter (/tp, /tp/monitor, /tp/monitor-obs) no lleva aviso: sin permiso, tampoco se mide nada
        const p = window.location.pathname;
        // Tampoco la vista previa de una campaña dentro del panel (/?aviso=…): taparía lo que se está mirando
        const preview = window.self !== window.top && new URLSearchParams(window.location.search).has('aviso');
        if (!preview && !getConsent() && p !== '/tp' && !p.startsWith('/tp/')) setShowBanner(true);
        return onOpenCookieSettings(() => setShowBanner(true));
    }, []);

    useEffect(() => {
        if (!blocks) return undefined;
        // El bloqueo va en <html>: las ventanas de la web ya usan el overflow de <body>
        const html = document.documentElement;
        const root = document.getElementById('root');
        const before = document.activeElement;
        const { overflow, scrollbarGutter } = html.style;
        if (window.innerWidth > html.clientWidth) html.style.scrollbarGutter = 'stable'; // sin salto al quitar la barra
        html.style.overflow = 'hidden';
        root.inert = true; // ni teclado ni lector de pantalla por detrás
        box.current?.focus({ preventScroll: true });
        // Quien ya había elegido y lo abre desde el pie puede salir sin cambiar nada
        const onKey = (e) => { if (e.key === 'Escape' && getConsent()) setShowBanner(false); };
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('keydown', onKey);
            root.inert = false;
            Object.assign(html.style, { overflow, scrollbarGutter });
            before?.focus?.({ preventScroll: true });
        };
    }, [blocks]);

    if (!showBanner) return null;

    const choose = (accepted) => {
        setConsent(accepted);
        setShowBanner(false);
    };

    const content = (
        <>
            <div className="flex items-start gap-3 text-gray-300">
                <Cookie className="w-6 h-6 text-blue-500 flex-shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-sm leading-relaxed text-left">
                    Si aceptas, usamos cookies propias, de Google Analytics y de YouTube para medir las visitas y mostrar anuncios personalizados en los vídeos.
                    Si las rechazas, la web funciona igual.{' '}
                    <a href="/politica-privacidad#cookies" className="text-blue-400 font-bold hover:underline">Más información</a>
                </p>
            </div>
            <div className={`flex w-full gap-3 flex-shrink-0 ${blocks ? '' : 'md:w-[320px]'}`}>
                <button type="button" onClick={() => choose(false)} className={BUTTON}>Rechazar</button>
                <button type="button" onClick={() => choose(true)} className={BUTTON}>Aceptar</button>
            </div>
        </>
    );

    // Fuera de #root, que queda inerte mientras bloquea
    return createPortal(blocks ? (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 overflow-y-auto overscroll-contain">
            <div
                ref={box}
                role="dialog"
                aria-modal="true"
                aria-label="Aviso de cookies"
                tabIndex={-1}
                className="w-full max-w-md m-auto p-5 sm:p-6 flex flex-col gap-5 bg-zinc-950 border border-zinc-700 rounded-2xl shadow-2xl shadow-black outline-none"
            >
                {content}
            </div>
        </div>
    ) : (
        <section
            aria-label="Aviso de cookies"
            className="fixed bottom-0 left-0 w-full z-[60] p-4 md:p-5 bg-zinc-950 border-t border-zinc-800 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        >
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 md:gap-6">{content}</div>
        </section>
    ), document.body);
}
