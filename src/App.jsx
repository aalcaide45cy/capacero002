import React, { Suspense, lazy } from 'react';
import V4Hub from './components/V4/V4Hub';

// Carga perezosa (Code-Splitting) para rutas secundarias:
// Evita descargar y evaluar librerías pesadas en la home principal.
const Header = lazy(() => import('./components/Header'));
const PrivacyCookies = lazy(() => import('./components/PrivacyCookies'));
const AnalyticsDashboard = lazy(() => import('./components/AnalyticsDashboard'));
const LazyEditor = lazy(() => import('./components/EditorMD/EditorEntry'));
const LazyTeleprompter = lazy(() => import('./components/Teleprompter/TeleprompterEntry'));
const LazyMonitor = lazy(() => import('./components/Teleprompter/remote/MonitorEntry'));
const GuidePage = lazy(() => import('./components/V4/GuidePage'));
const V4VideoPage = lazy(() => import('./components/V4/V4VideoPage'));
const LazyDieta = lazy(() => import('./components/Dieta/DietaApp'));
const ToolGate = lazy(() => import('./components/Access/ToolGate'));
const ToolsHub = lazy(() => import('./components/Access/ToolsHub'));

function RouteLoadingFallback() {
    return (
        <div className="min-h-screen bg-black flex items-center justify-center text-zinc-400">
            <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-semibold tracking-wider uppercase text-zinc-500">Cargando módulo...</span>
            </div>
        </div>
    );
}

function App() {
    const currentPath = window.location.pathname;

    // 1. Redirección limpia de /v4 a la raíz / para evitar contenido duplicado en SEO
    if (currentPath === '/v4' || currentPath === '/v4/' || currentPath.startsWith('/v4/')) {
        window.history.replaceState({}, '', '/');
        return <V4Hub />;
    }

    // 2. Ruta individual indexable por vídeo (/video/:slug)
    if (currentPath.startsWith('/video/') || currentPath === '/video') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <V4VideoPage />
            </Suspense>
        );
    }

    // 3. Intercepción de ruta para el Panel Privado de Estadísticas
    if (currentPath === '/estadisticas' || currentPath === '/estadisticas/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <ToolGate slug="estadisticas" name="Estadísticas del canal">
                    <AnalyticsDashboard />
                </ToolGate>
            </Suspense>
        );
    }

    // 4. Intercepción de ruta para el Editor MD (Carga diferida aislada de CodeMirror)
    if (currentPath === '/editor' || currentPath === '/editor/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <ToolGate slug="editor" name="Editor Markdown">
                    <LazyEditor />
                </ToolGate>
            </Suspense>
        );
    }

    // 4a. Monitor del teleprompter en el PC (cámara remota del móvil)
    if (currentPath === '/tp/monitor' || currentPath === '/tp/monitor/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <ToolGate slug="teleprompter" name="Monitor del teleprompter">
                    <LazyMonitor />
                </ToolGate>
            </Suspense>
        );
    }

    // 4a'. Monitor limpio para OBS (solo la imagen)
    if (currentPath === '/tp/monitor-obs' || currentPath === '/tp/monitor-obs/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <LazyMonitor clean />
            </Suspense>
        );
    }

    // 4b. Intercepción de ruta para el Teleprompter (herramienta oculta, todo en localStorage)
    if (currentPath === '/tp' || currentPath === '/tp/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <ToolGate slug="teleprompter" name="Teleprompter">
                    <LazyTeleprompter />
                </ToolGate>
            </Suspense>
        );
    }

    // 4c. Sección privada de dieta (/dieta y subrutas): acceso de propietario validado en servidor
    if (currentPath === '/dieta' || currentPath.startsWith('/dieta/')) {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <LazyDieta />
            </Suspense>
        );
    }

    // 4d. Portada privada con las herramientas de la cuenta que ha entrado con Google
    if (currentPath === '/herramientas' || currentPath === '/herramientas/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <ToolsHub />
            </Suspense>
        );
    }

    // 4e. Enlace directo a la guía gratis, para los vídeos de YouTube
    if (currentPath === '/guia' || currentPath === '/guia/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <GuidePage />
            </Suspense>
        );
    }

    // 5. Intercepción de ruta para Privacidad y Legal
    if (currentPath === '/politica-privacidad' || currentPath === '/politica-privacidad/') {
        return (
            <Suspense fallback={<RouteLoadingFallback />}>
                <div className="min-h-screen bg-black">
                    <Header isSticky={false} compactLogo={true} />
                    <div style={{ paddingTop: '80px' }}>
                        <PrivacyCookies />
                    </div>
                </div>
            </Suspense>
        );
    }

    // 6. Limpieza automática de URL en el navegador para rutas obsoletas (/calculadora, /v2-back, etc.)
    if (currentPath !== '/' && currentPath !== '') {
        window.history.replaceState({}, '', '/');
    }

    // 6. RUTA PRINCIPAL (/)
    return <V4Hub />;
}

export default App;
