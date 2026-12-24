import React from 'react';
import { useAccess, loginUrl, discordUrl, offersDiscord, logout, Screen, PrimaryLink, GhostLink, DiscordLink, GhostBtn } from './ToolGate';

// /herramientas: portada privada con las herramientas a las que tiene acceso la cuenta que ha entrado.
export default function ToolsHub() {
    const { status, me, reload } = useAccess();
    if (status === 'loading') return <Screen><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Cargando…</p></Screen>;
    if (status === 'error') return <Screen><h1 className="mb-3 text-lg font-bold">No se pudo cargar</h1><GhostBtn onClick={reload}>Reintentar</GhostBtn></Screen>;
    if (!me.configured) return <Screen><h1 className="mb-2 text-lg font-bold">Herramientas</h1><p className="text-sm text-zinc-400">El acceso con Google aún no está configurado.</p></Screen>;
    if (!me.loggedIn && offersDiscord(me)) {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">Herramientas del canal</h1>
                <p className="mb-6 text-sm text-zinc-400">Para miembros de Capa Cero 3D.</p>
                <DiscordLink href={discordUrl('/herramientas')} />
                <GhostLink href={loginUrl('/herramientas')}>Entrar con Google</GhostLink>
                <p className="mt-4 text-xs text-zinc-500">Usa la cuenta de Discord con la que estás en el servidor de miembros.</p>
            </Screen>
        );
    }
    if (!me.loggedIn) {
        return (
            <Screen>
                <h1 className="mb-2 text-xl font-bold">Herramientas del canal</h1>
                <p className="mb-6 text-sm text-zinc-400">Para miembros de Capa Cero 3D. Entra con tu cuenta de Google.</p>
                <PrimaryLink href={loginUrl('/herramientas')}>Entrar con Google</PrimaryLink>
            </Screen>
        );
    }
    const mine = me.tools.filter(t => me.isOwner || t.allowed);
    return (
        <div className="min-h-screen bg-black text-zinc-100 flex items-center justify-center p-5">
            <div className="w-full max-w-md">
                <h1 className="text-2xl font-bold">Tus herramientas</h1>
                <p className="mb-5 mt-1 text-sm text-zinc-400">{me.user?.name || me.user?.email}{me.user?.provider === 'discord' && me.user.level ? ` · ${me.user.level}` : ''}</p>
                {mine.length === 0 && (
                    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 text-sm text-zinc-300">
                        {me.user?.provider === 'discord' ? 'Tu nivel todavía no incluye ninguna herramienta.' : 'Esta cuenta no tiene acceso a ninguna herramienta. Si eres miembro, prueba con la otra cuenta de Google.'}
                        <div className="mt-4"><PrimaryLink href="https://www.youtube.com/channel/UCWKLBuYTfVEDwsCFc5GyEOQ/join">Hazte miembro del canal</PrimaryLink></div>
                    </div>
                )}
                <div className="space-y-3">
                    {mine.map(t => (
                        <a key={t.slug} href={t.path} className="block rounded-2xl border border-zinc-800 bg-zinc-900/70 px-5 py-4 hover:border-cyan-500/60">
                            <span className="text-[17px] font-semibold">{t.name}</span>
                            <span className="ml-2 text-xs text-zinc-500">{t.path}</span>
                        </a>
                    ))}
                </div>
                <div className="mt-6"><GhostBtn onClick={logout}>Salir</GhostBtn></div>
            </div>
        </div>
    );
}
