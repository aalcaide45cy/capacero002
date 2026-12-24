import React, { useCallback, useEffect, useState } from 'react';
import { discordLoginVisible } from '../../utils/discordLogin';

// Puerta de acceso para las herramientas privadas. Pregunta a /api/auth/me quién ha entrado (cuenta de Google) y si su
// membresía del canal, su invitación o su condición de propietario le da acceso a la herramienta con este identificador.
// Si el servidor aún no tiene configurado Google (enforced === false) deja pasar para no bloquear al propietario.

export function useAccess() {
    const [state, setState] = useState({ status: 'loading', me: null });
    const load = useCallback(() => {
        setState(s => ({ ...s, status: 'loading' }));
        fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
            .then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
            .then(me => setState({ status: 'ready', me }))
            .catch(() => setState({ status: 'error', me: null }));
    }, []);
    useEffect(load, [load]);
    return { ...state, reload: load };
}

const nextParam = (next) => encodeURIComponent(next || window.location.pathname + window.location.search);
export const loginUrl = (next) => `/api/auth/login?next=${nextParam(next)}`;
export const discordUrl = (next) => `/api/auth/discord?next=${nextParam(next)}`;
/** ¿Se ofrece Discord? Solo si el servidor lo tiene conectado y el botón está publicado. */
export const offersDiscord = (me) => Boolean(me?.discord && discordLoginVisible());

export async function logout() {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } catch { /* sin red: se recarga igualmente */ }
    window.location.reload();
}

export function Screen({ children }) {
    return (
        <div className="min-h-screen bg-black text-zinc-100 flex items-center justify-center p-5">
            <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900/70 p-7 text-center">{children}</div>
        </div>
    );
}

const btn = 'block w-full rounded-xl px-4 py-3 text-[15px] font-semibold transition';
export const PrimaryLink = ({ href, children }) => <a href={href} className={`${btn} bg-cyan-500 text-black hover:bg-cyan-400`}>{children}</a>;
export const GhostLink = ({ href, children }) => <a href={href} className={`${btn} mt-2 border border-zinc-700 text-zinc-200 hover:bg-zinc-800`}>{children}</a>;
export const DiscordLink = ({ href }) => (
    <a href={href} className={`${btn} flex items-center justify-center gap-2.5 bg-[#5865F2] text-white hover:bg-[#4752C4]`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" /></svg>
        Entrar con Discord
    </a>
);
export const GhostBtn = ({ onClick, children }) => <button type="button" onClick={onClick} className={`${btn} mt-2 border border-zinc-700 text-zinc-200 hover:bg-zinc-800`}>{children}</button>;

// Sin conexión (p. ej. teleprompter instalado en el móvil) se deja pasar a quien tuvo acceso comprobado en los últimos 7 días.
const CACHE_KEY = 'cc_tool_access';
const CACHE_MS = 7 * 86400e3;
const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { return {}; } };
const writeCache = (slug, ok) => {
    try { const c = readCache(); if (ok) c[slug] = Date.now(); else delete c[slug]; localStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch { /* sin almacenamiento */ }
};

export default function ToolGate({ slug, name, children }) {
    const { status, me, reload } = useAccess();
    const tool = me?.tools?.find(t => t.slug === slug);
    const allowed = Boolean(tool?.allowed || (me?.loggedIn && me.isOwner));
    useEffect(() => { if (status === 'ready' && me.enforced) writeCache(slug, allowed); }, [status, me, slug, allowed]);

    if (status === 'loading') {
        return (
            <Screen>
                <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Comprobando acceso…</p>
            </Screen>
        );
    }
    if (status === 'error') {
        if (Date.now() - (readCache()[slug] || 0) < CACHE_MS) return children;
        return (
            <Screen>
                <h1 className="mb-2 text-lg font-bold">No se pudo comprobar el acceso</h1>
                <p className="mb-5 text-sm text-zinc-400">Revisa la conexión e inténtalo de nuevo.</p>
                <GhostBtn onClick={reload}>Reintentar</GhostBtn>
            </Screen>
        );
    }
    if (!me.enforced) return children;

    if (allowed) return children;

    const title = name || tool?.name || 'Herramienta privada';
    if (!me.loggedIn && offersDiscord(me)) {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">{title}</h1>
                <p className="mb-6 text-sm text-zinc-400">Herramienta para miembros del canal de Capa Cero 3D.</p>
                <DiscordLink href={discordUrl()} />
                <GhostLink href={loginUrl()}>Entrar con Google</GhostLink>
                <p className="mt-4 text-xs text-zinc-500">Usa la cuenta de Discord con la que estás en el servidor de miembros.</p>
            </Screen>
        );
    }
    if (!me.loggedIn) {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">{title}</h1>
                <p className="mb-6 text-sm text-zinc-400">Herramienta para miembros del canal de Capa Cero 3D. Entra con tu cuenta de Google.</p>
                <PrimaryLink href={loginUrl()}>Entrar con Google</PrimaryLink>
                <p className="mt-4 text-xs text-zinc-500">Usa la cuenta con la que eres miembro del canal.</p>
            </Screen>
        );
    }
    if (!tool || tool.access === 'admin') {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">{title}</h1>
                <p className="mb-6 text-sm text-zinc-400">Esta herramienta es privada.</p>
                <GhostBtn onClick={logout}>Usar otra cuenta</GhostBtn>
            </Screen>
        );
    }
    if (me.user?.provider === 'discord') {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">{title}</h1>
                <p className="mb-6 text-sm text-zinc-400">{me.user.level ? <>Tu nivel (<b>{me.user.level}</b>) no incluye esta herramienta.</> : 'Tu nivel no incluye esta herramienta.'}</p>
                <PrimaryLink href="/herramientas">Ver mis herramientas</PrimaryLink>
                <GhostBtn onClick={logout}>Usar otra cuenta</GhostBtn>
            </Screen>
        );
    }
    return (
        <Screen>
            <h1 className="mb-2 text-xl font-bold">{title}</h1>
            <p className="mb-1 text-sm text-zinc-300">Tu cuenta <b>{me.user?.email}</b> no tiene acceso a esta herramienta.</p>
            <p className="mb-6 text-sm text-zinc-400">Es para miembros del canal. Si ya lo eres, prueba con la otra cuenta de Google con la que te hiciste miembro.</p>
            <PrimaryLink href="https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join">Hazte miembro del canal</PrimaryLink>
            <GhostBtn onClick={logout}>Usar otra cuenta</GhostBtn>
        </Screen>
    );
}
