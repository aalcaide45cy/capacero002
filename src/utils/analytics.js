/**
 * Capa Cero Analytics Engine v4
 * Sistema integral de telemetría, geolocalización, atribución de suscriptores,
 * dwell time por secciones, interacciones y sincronización con el servidor (Neon)
 * sin impacto en el rendimiento ni en los Core Web Vitals.
 */

import { saveSession as storeSession, saveEvent as storeEvent } from './analyticsStorage';
import { hasConsent, onConsentChange } from './cookieConsent';
import { takeSignupCounts } from './signupStats';
import { openTrailPage, trailEvent } from './webTrail';

// Sin permiso de cookies no se guarda ni se envía nada de la sesión del visitante
const saveSession = async (session) => (hasConsent() ? storeSession(session) : undefined);
const saveEvent = async (event) => {
    if (!hasConsent()) return undefined;
    trailEvent(event);
    return storeEvent(event);
};


// Identificadores únicos y persistentes
export const getUserId = () => {
    let uid = localStorage.getItem('capa_cero_uid');
    if (!uid) {
        uid = 'usr_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36).substring(4);
        localStorage.setItem('capa_cero_uid', uid);
    }
    return uid;
};

export const getSessionId = () => {
    if (!hasConsent()) return null;
    let sid = sessionStorage.getItem('capa_cero_sid');
    if (!sid) {
        sid = 'ses_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
        sessionStorage.setItem('capa_cero_sid', sid);
    }
    return sid;
};

// Detección del canal de origen / referrer / UTM
export const getOrigin = () => {
    try {
        const params = new URLSearchParams(window.location.search);
        const paramOrigin = params.get('origen') || params.get('utm_source') || params.get('source');
        if (paramOrigin) {
            const med = params.get('utm_medium') ? ` (${params.get('utm_medium')})` : '';
            return `${paramOrigin}${med}`;
        }

        const referrer = document.referrer;
        if (referrer) {
            const refLower = referrer.toLowerCase();
            if (refLower.includes('youtube.com') || refLower.includes('youtu.be')) return 'YouTube (Canal/Vídeo)';
            if (refLower.includes('tiktok.com') || refLower.includes('vm.tiktok.com')) return 'TikTok (@capacero)';
            if (refLower.includes('instagram.com')) return 'Instagram (@capa.cero_3d)';
            if (refLower.includes('facebook.com') || refLower.includes('fb.me')) return 'Facebook';
            if (refLower.includes('t.co') || refLower.includes('twitter.com') || refLower.includes('x.com')) return 'X / Twitter';
            if (refLower.includes('google.')) return 'Google Search (Orgánico)';
            if (refLower.includes('bing.') || refLower.includes('duckduckgo.')) return 'Buscador Externo';
            try {
                return new URL(referrer).hostname;
            } catch (e) {
                return referrer;
            }
        }

        const ua = navigator.userAgent || '';
        const uaLower = ua.toLowerCase();
        if (uaLower.includes('tiktok') || uaLower.includes('bytedance') || uaLower.includes('musical_ly')) return 'TikTok (App)';
        if (uaLower.includes('instagram')) return 'Instagram (App)';
        if (uaLower.includes('fban') || uaLower.includes('fbav')) return 'Facebook (App)';

        return 'Directo / Favoritos';
    } catch (e) {
        return 'Directo';
    }
};

// Detección técnica de dispositivo, SO y Navegador
export const getDeviceDetails = () => {
    const ua = navigator.userAgent || '';
    let device = 'Desktop';
    let os = 'Desconocido';
    let browser = 'Desconocido';

    // Device
    if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
        device = 'Tablet';
    } else if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated/i.test(ua)) {
        device = 'Móvil';
    }

    // OS
    if (/Windows NT 10.0/i.test(ua)) os = 'Windows 10/11';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS / iPadOS';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Linux/i.test(ua)) os = 'Linux';

    // Browser
    if (/TikTok/i.test(ua)) browser = 'TikTok In-App';
    else if (/Instagram/i.test(ua)) browser = 'Instagram In-App';
    else if (/Edg/i.test(ua)) browser = 'Microsoft Edge';
    else if (/Chrome/i.test(ua) && !/Chromium|Edg/i.test(ua)) browser = 'Chrome';
    else if (/Safari/i.test(ua) && !/Chrome|Edg/i.test(ua)) browser = 'Safari';
    else if (/Firefox/i.test(ua)) browser = 'Firefox';
    else if (/Opera|OPR/i.test(ua)) browser = 'Opera';

    return {
        device,
        os,
        browser,
        screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        language: navigator.language || 'es-ES'
    };
};

// Bandera Emoji según código ISO (ej: 'ES' -> 🇪🇸)
const getFlagEmoji = (countryCode) => {
    if (!countryCode || countryCode.length !== 2) return '🌐';
    const codePoints = countryCode
        .toUpperCase()
        .split('')
        .map(char => 127397 + char.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
};

// Detección de GeoLocalización (con caché de sesión para máxima velocidad)
export const getGeoLocation = async () => {
    const cached = sessionStorage.getItem('capa_cero_geo');
    if (cached) {
        try {
            return JSON.parse(cached);
        } catch (e) {}
    }

    // Si no se sabe la ubicación se deja vacía: nunca se inventa
    const defaultGeo = { country: '', countryCode: '', flag: '', region: '', city: '', ip: '' };

    // La consulta envía la IP a un tercero (ipwho.is): solo con permiso
    if (!hasConsent()) return defaultGeo;

    try {
        // Proveedor GeoIP gratuito y sin API key (ipwho.is)
        const res = await fetch('https://ipwho.is/', { cache: 'force-cache' });
        const data = await res.json();
        if (data && data.success !== false) {
            const geo = {
                country: data.country || '',
                countryCode: data.country_code || '',
                flag: data.flag?.emoji || (data.country_code ? getFlagEmoji(data.country_code) : ''),
                region: data.region || data.city || '',
                city: data.city || '',
                ip: data.ip ? data.ip.replace(/\.\d+$/, '.xxx') : 'Anon'
            };
            sessionStorage.setItem('capa_cero_geo', JSON.stringify(geo));
            return geo;
        }
    } catch (err) {
        // Fallback rápido
    }

    return defaultGeo;
};

// --- ESTADO DE SESIÓN GLOBAL EN MEMORIA ---
let currentSession = null;
let activeDwellInterval = null;
let sectionTimes = {
    'Hero Principal': 0,
    'Videoteca Grid': 0,
    'Doctor 3D': 0,
    'Descargas': 0,
    'Modal de Vídeo': 0
};
let currentActiveSection = 'Hero Principal';
let lastTickTime = Date.now();
let isWindowFocused = true;

// Buffers de interacciones en memoria
let sessionClickedCards = [];
let sessionDownloadedItems = [];
let sessionSearchTerms = [];
let sessionDoctorConsults = [];

// Envío del detalle de la sesión a Neon (/api/track), sin bloquear: sendBeacon o fetch keepalive
export const sendSessionToServer = (extraData = {}) => {
    if (!hasConsent()) return;
    try {
        const targetUrl = '/api/track';

        const payload = {
            timestamp: currentSession?.timestamp || new Date().toISOString(),
            sessionId: currentSession?.sessionId || getSessionId(),
            country: currentSession?.country || '',
            countryCode: currentSession?.countryCode || '',
            flag: currentSession?.flag || '',
            region: currentSession?.region || '',
            city: currentSession?.city || '',
            device: currentSession?.device || '',
            os: currentSession?.os || '',
            browser: currentSession?.browser || '',
            origin: currentSession?.origin || getOrigin(),
            totalActiveSeconds: currentSession?.totalActiveSeconds || 0,
            hasSubscribed: currentSession?.hasSubscribed || false,
            subscribedFrom: currentSession?.subscribedFrom || '',
            dwellTimes: currentSession?.dwellTimes || { ...sectionTimes },
            clickedCards: [...new Set(sessionClickedCards)],
            downloads: [...new Set(sessionDownloadedItems)],
            searches: [...new Set(sessionSearchTerms)],
            doctorConsults: [...new Set(sessionDoctorConsults)],
            signup: takeSignupCounts(),
            ...extraData
        };

        const jsonStr = JSON.stringify(payload);

        // Envío en segundo plano sin bloquear el hilo principal (sendBeacon cuesta 0ms)
        if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
            const blob = new Blob([jsonStr], { type: 'text/plain;charset=utf-8' });
            navigator.sendBeacon(targetUrl, blob);
        } else {
            fetch(targetUrl, {
                method: 'POST',
                keepalive: true,
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: jsonStr
            }).catch(() => {});
        }
    } catch (e) {}
};

// Sincronizar sesión activa a IndexedDB
const persistCurrentSession = () => {
    if (!currentSession) return;
    currentSession.dwellTimes = { ...sectionTimes };
    saveSession(currentSession);
};

// Recuento anónimo para quien no ha aceptado: solo la página de entrada y la web de procedencia.
// No guarda nada en el dispositivo; el identificador es nuevo en cada envío y no permite reconocer a nadie.
let anonymousVisitSent = false;
const sendAnonymousVisit = () => {
    if (anonymousVisitSent) return;
    anonymousVisitSent = true;
    let from = '';
    try { from = new URL(document.referrer).hostname; } catch (e) {}
    if (from === location.hostname) return; // viene de otra página de la web: ya se contó al entrar
    fetch('/api/track', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId: `usr_anon${Math.random().toString(36).slice(2, 12)}`, path: location.pathname, referrer: from })
    }).catch(() => {});
};

// Inicializar la sesión del visitante
let waitingForConsent = false;
export const initAnalyticsSession = async () => {
    if (currentSession) return currentSession;

    if (!hasConsent()) {
        sendAnonymousVisit();
        if (!waitingForConsent) {
            waitingForConsent = true;
            const stop = onConsentChange((accepted) => {
                if (!accepted) return;
                stop();
                waitingForConsent = false;
                // Lo que hizo antes de aceptar no se envía
                sessionClickedCards = [];
                sessionDownloadedItems = [];
                sessionSearchTerms = [];
                sessionDoctorConsults = [];
                initAnalyticsSession();
            });
        }
        return null;
    }

    openTrailPage();
    const sessionId = getSessionId();
    const userId = getUserId();
    const origin = getOrigin();
    const deviceDetails = getDeviceDetails();
    const geo = await getGeoLocation();

    currentSession = {
        sessionId,
        userId,
        timestamp: new Date().toISOString(),
        ip: geo.ip,
        country: geo.country,
        countryCode: geo.countryCode,
        flag: geo.flag,
        region: geo.region,
        city: geo.city,
        device: deviceDetails.device,
        os: deviceDetails.os,
        browser: deviceDetails.browser,
        screen: deviceDetails.screen,
        language: deviceDetails.language,
        origin,
        totalActiveSeconds: 0,
        scrollDepth: 0,
        hasSubscribed: false,
        subscribedFrom: null,
        isReal: true,
        isDemo: false,
        dwellTimes: { ...sectionTimes }
    };

    await saveSession(currentSession);
    await saveEvent({
        sessionId,
        type: 'session_start',
        details: {
            origin,
            country: geo.country,
            city: geo.city,
            device: deviceDetails.device,
            browser: deviceDetails.browser
        }
    });

    // Iniciar temporizador de tiempo activo
    setupActiveTimeTracker();

    // Iniciar observador de scroll depth
    setupScrollTracker();

    // Registrar la visita en Neon (una por sesión)
    try {
        if (!sessionStorage.getItem('capa_cero_visit_sent')) {
            sessionStorage.setItem('capa_cero_visit_sent', '1');
            if (!anonymousVisitSent) fetch('/api/track', {
                method: 'POST',
                keepalive: true,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    visitorId: userId, path: location.pathname, referrer: document.referrer || origin,
                    country: geo.country, city: geo.city, device: deviceDetails.device, os: deviceDetails.os, browser: deviceDetails.browser
                })
            }).catch(() => {});
        }
    } catch (e) {}

    // Enviar la sesión al servidor en segundo plano sin retrasar el primer render
    if (typeof window !== 'undefined') {
        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(() => sendSessionToServer(), { timeout: 3500 });
        } else {
            setTimeout(() => sendSessionToServer(), 3000);
        }
    }

    return currentSession;
};

// Temporizador de permanencia activa optimizado
const setupActiveTimeTracker = () => {
    if (activeDwellInterval) clearInterval(activeDwellInterval);

    window.addEventListener('focus', () => { isWindowFocused = true; lastTickTime = Date.now(); });
    window.addEventListener('blur', () => {
        isWindowFocused = false;
        persistCurrentSession();
        sendSessionToServer();
    });
    document.addEventListener('visibilitychange', () => {
        isWindowFocused = !document.hidden;
        lastTickTime = Date.now();
        if (document.hidden) {
            persistCurrentSession();
            sendSessionToServer();
        }
    });
    window.addEventListener('pagehide', () => {
        persistCurrentSession();
        sendSessionToServer();
    });

    let ticksCount = 0;
    activeDwellInterval = setInterval(() => {
        if (!isWindowFocused || !currentSession) return;

        const now = Date.now();
        const deltaSec = Math.round((now - lastTickTime) / 1000);
        lastTickTime = now;

        if (deltaSec > 0 && deltaSec < 15) {
            currentSession.totalActiveSeconds = (currentSession.totalActiveSeconds || 0) + deltaSec;
            if (currentActiveSection && sectionTimes[currentActiveSection] !== undefined) {
                sectionTimes[currentActiveSection] += deltaSec;
            } else if (currentActiveSection) {
                sectionTimes[currentActiveSection] = (sectionTimes[currentActiveSection] || 0) + deltaSec;
            }

            ticksCount++;
            // Persistir de forma eficiente cada 15 segundos en segundo plano
            if (ticksCount % 3 === 0) {
                persistCurrentSession();
            }
        }
    }, 5000);
};

// Cambiar la sección activa actual para medir tiempo de permanencia (Dwell Time)
export const setActiveSection = (sectionName) => {
    currentActiveSection = sectionName;
    if (sectionTimes[sectionName] === undefined) {
        sectionTimes[sectionName] = 0;
    }
};

// Rastreador de Scroll Depth optimizado con requestAnimationFrame
let reachedMilestones = new Set();
const setupScrollTracker = () => {
    let ticking = false;
    const handleScroll = () => {
        if (reachedMilestones.size >= 4) {
            window.removeEventListener('scroll', handleScroll);
            return;
        }

        if (!ticking) {
            window.requestAnimationFrame(() => {
                const h = document.documentElement;
                const b = document.body;
                const totalHeight = (h.scrollHeight || b.scrollHeight) - h.clientHeight;
                if (totalHeight > 0) {
                    const scrollPos = h.scrollTop || b.scrollTop || window.scrollY;
                    const percent = Math.min(100, Math.round((scrollPos / totalHeight) * 100));

                    [25, 50, 75, 100].forEach(milestone => {
                        if (percent >= milestone && !reachedMilestones.has(milestone)) {
                            reachedMilestones.add(milestone);
                            if (currentSession) {
                                currentSession.scrollDepth = milestone;
                                persistCurrentSession();
                            }
                            saveEvent({
                                sessionId: getSessionId(),
                                type: 'scroll_depth',
                                details: { depth: milestone }
                            });
                        }
                    });
                }
                ticking = false;
            });
            ticking = true;
        }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
};

// --- EVENTOS PÚBLICOS DE TELEMETRÍA ---

// 1. Clic en Tarjeta de Vídeo / Producto
export const trackCardClick = (cardData) => {
    const title = cardData.title || cardData.name || 'Tutorial';
    sessionClickedCards.push(title);

    const payload = {
        title,
        id: cardData.id || '',
        category: cardData.category || 'General',
        sourceSection: currentActiveSection
    };

    saveEvent({
        sessionId: getSessionId(),
        type: 'card_click',
        details: payload
    });

    if (window.gtag) {
        window.gtag('event', 'select_content', {
            content_type: 'video_card',
            item_id: cardData.id,
            item_name: title
        });
    }
};

// 2. Apertura de Modal de Vídeo / Reproducción
export const trackVideoOpen = (video) => {
    const title = video.title || 'Tutorial';
    sessionClickedCards.push(title);

    const payload = {
        title,
        id: video.id || '',
        category: video.category || 'General',
        youtubeId: video.youtubeId || ''
    };

    setActiveSection('Modal de Vídeo');

    saveEvent({
        sessionId: getSessionId(),
        type: 'video_open',
        details: payload
    });

    if (window.gtag) {
        window.gtag('event', 'video_open', {
            video_title: video.title,
            video_id: video.youtubeId
        });
    }
};

// 2b. Telemetría IFrame API de Reproducción de Vídeo (Fase 05)
export const trackVideoStart = (video) => {
    if (!video) return;
    const payload = {
        video_title: video.title || 'Tutorial',
        video_id: video.youtubeId || video.id || '',
        video_category: video.category || 'General'
    };
    saveEvent({
        sessionId: getSessionId(),
        type: 'video_start',
        details: payload
    });
    if (window.gtag) {
        window.gtag('event', 'video_start', payload);
    }
};

export const trackVideoProgress = (video, percent) => {
    if (!video) return;
    const payload = {
        video_title: video.title || 'Tutorial',
        video_id: video.youtubeId || video.id || '',
        video_category: video.category || 'General',
        video_percent: percent
    };
    saveEvent({
        sessionId: getSessionId(),
        type: 'video_progress',
        details: payload
    });
    if (window.gtag) {
        window.gtag('event', 'video_progress', payload);
    }
};

export const trackVideoComplete = (video) => {
    if (!video) return;
    const payload = {
        video_title: video.title || 'Tutorial',
        video_id: video.youtubeId || video.id || '',
        video_category: video.category || 'General'
    };
    saveEvent({
        sessionId: getSessionId(),
        type: 'video_complete',
        details: payload
    });
    if (window.gtag) {
        window.gtag('event', 'video_complete', payload);
    }
    sendSessionToServer({
        completedVideo: video.title || ''
    });
};

// 3. Suscripción al Canal (¡CON ATRIBUCIÓN EXACTA!)
export const trackSubscribe = (sourceContext = 'Hero CTA', videoDetails = null) => {
    const videoTitle = videoDetails?.title || (sourceContext.includes('Vídeo:') ? sourceContext.replace('Vídeo: ', '') : null);
    const attribution = videoTitle ? `Vídeo: ${videoTitle}` : sourceContext;

    if (currentSession) {
        currentSession.hasSubscribed = true;
        currentSession.subscribedFrom = attribution;
        persistCurrentSession();
    }

    saveEvent({
        sessionId: getSessionId(),
        type: 'subscribe_click',
        details: {
            source: attribution,
            videoTitle: videoTitle || null,
            section: currentActiveSection
        }
    });

    sendSessionToServer({
        hasSubscribed: true,
        subscribedFrom: attribution
    });

    if (window.gtag) {
        window.gtag('event', 'conversion', {
            send_to: 'subscribe',
            event_category: 'Channel Subscription',
            event_label: attribution
        });
    }
};

// 4. Descarga de Perfil / Archivo .3MF
export const trackDownload = (downloadItem, video = null) => {
    const label = downloadItem.label || downloadItem.name || 'Descarga';
    sessionDownloadedItems.push(label);

    const payload = {
        label,
        url: downloadItem.url || '',
        videoTitle: video?.title || 'Descarga Directa',
        category: video?.category || 'Recursos'
    };

    saveEvent({
        sessionId: getSessionId(),
        type: 'download_click',
        details: payload
    });

    if (window.gtag) {
        window.gtag('event', 'file_download', {
            file_name: payload.label,
            video_origin: payload.videoTitle
        });
    }
};

// 5. Diagnóstico de Doctor 3D
export const trackDoctorSelect = (problem, clickedVideo = false) => {
    sessionDoctorConsults.push(problem.title);

    saveEvent({
        sessionId: getSessionId(),
        type: 'doctor3d_select',
        details: {
            symptom: problem.title,
            keyword: problem.keywordSearch,
            clickedVideoSolution: clickedVideo
        }
    });
};

// 6. Búsqueda en el buscador (con debounce de 1.2s y evento search_no_results)
let searchDebounce = null;
export const trackSearch = (searchTerm, resultsCount = 0) => {
    if (!searchTerm || searchTerm.trim().length < 2) return;
    const cleanTerm = searchTerm.trim();

    if (searchDebounce) clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
        sessionSearchTerms.push(cleanTerm);
        const count = typeof resultsCount === 'number' ? resultsCount : 0;

        saveEvent({
            sessionId: getSessionId(),
            type: 'search_query',
            details: {
                term: cleanTerm,
                resultsCount: count
            }
        });

        if (window.gtag) {
            window.gtag('event', 'search', {
                search_term: cleanTerm,
                results_count: count
            });

            if (count === 0) {
                window.gtag('event', 'search_no_results', {
                    search_term: cleanTerm
                });
            }
        }

        if (count === 0) {
            saveEvent({
                sessionId: getSessionId(),
                type: 'search_no_results',
                details: { term: cleanTerm }
            });
        }
    }, 1200);
};

// 7. Clic en Redes Sociales
export const trackSocialClick = (platform) => {
    saveEvent({
        sessionId: getSessionId(),
        type: 'social_click',
        details: { platform }
    });

    if (window.gtag) {
        window.gtag('event', 'social_interaction', { platform });
    }
};

export const trackFilterSelect = (filter) => {
    saveEvent({ sessionId: getSessionId(), type: 'filter_select', details: { filter } });
};
export const trackCategorySelect = (category) => {
    saveEvent({ sessionId: getSessionId(), type: 'category_select', details: { category } });
};
export const trackEvent = (eventName, params = {}) => {
    if (window.gtag) window.gtag('event', eventName, params);
};
