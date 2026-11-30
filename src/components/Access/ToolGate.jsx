import React, { useCallback, useEffect, useState } from 'react';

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

export const loginUrl = (next) => `/api/auth/login?next=${encodeURIComponent(next || window.location.pathname + window.location.search)}`;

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
