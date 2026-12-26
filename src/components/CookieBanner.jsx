import React, { useState, useEffect } from 'react';
import { Cookie } from 'lucide-react';
import { getConsent, onOpenCookieSettings, setConsent } from '../utils/cookieConsent';

// Mismo estilo para los dos botones: rechazar debe ser tan fácil y visible como aceptar
const BUTTON = 'flex-1 md:flex-none md:min-w-[150px] px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors active:scale-95 cursor-pointer';

export default function CookieBanner() {
    const [showBanner, setShowBanner] = useState(false);

    useEffect(() => {
        // El teleprompter (/tp, /tp/monitor, /tp/monitor-obs) no lleva aviso: sin permiso, tampoco se mide nada
        const p = window.location.pathname;
        // Tampoco la vista previa de una campaña dentro del panel (/?aviso=…): taparía lo que se está mirando
        const preview = window.self !== window.top && new URLSearchParams(window.location.search).has('aviso');
        if (!preview && !getConsent() && p !== '/tp' && !p.startsWith('/tp/')) setShowBanner(true);
        return onOpenCookieSettings(() => setShowBanner(true));
    }, []);

    if (!showBanner) return null;

    const choose = (accepted) => {
        setConsent(accepted);
        setShowBanner(false);
    };

    return (
        <section
            aria-label="Aviso de cookies"
            className="fixed bottom-0 left-0 w-full z-[60] p-4 md:p-5 bg-zinc-950 border-t border-zinc-800 shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
        >
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 md:gap-6">
                <div className="flex items-start gap-3 text-gray-300">
                    <Cookie className="w-6 h-6 text-blue-500 flex-shrink-0 mt-0.5" />
                    <p className="text-sm leading-relaxed text-left">
                        Si aceptas, usamos cookies propias, de Google Analytics y de YouTube para medir las visitas y mostrar anuncios personalizados en los vídeos.
                        Si las rechazas, la web funciona igual.{' '}
                        <a href="/politica-privacidad#cookies" className="text-blue-400 font-bold hover:underline">Más información</a>
                    </p>
                </div>
                <div className="flex w-full md:w-auto gap-3 flex-shrink-0">
                    <button type="button" onClick={() => choose(false)} className={BUTTON}>Rechazar</button>
                    <button type="button" onClick={() => choose(true)} className={BUTTON}>Aceptar</button>
                </div>
            </div>
        </section>
    );
}
