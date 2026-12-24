import React, { useEffect } from 'react';
import { discordLoginVisible } from '../utils/discordLogin';
import { openCookieSettings } from '../utils/cookieConsent';

export default function PrivacyCookies() {
    // La página se pinta después de cargar, así que el navegador no encuentra solo el apartado enlazado (#newsletter, #cookies).
    useEffect(() => { document.getElementById(window.location.hash.slice(1))?.scrollIntoView(); }, []);

    return (
        <div className="max-w-4xl mx-auto px-6 py-16 text-gray-300">
            <h1 className="text-4xl md:text-5xl font-extrabold text-white mb-10 tracking-tight">Política de Privacidad y Cookies</h1>
            
            <div className="space-y-10 text-lg leading-relaxed">
                <section>
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">1. Identificación del Responsable</h2>
                    <p className="text-gray-400">En estricto cumplimiento de la Ley de Servicios de la Sociedad de la Información y el Comercio Electrónico (LSSI-CE) y el Reglamento General de Protección de Datos (RGPD), Capa Cero informa que el tratamiento de los datos recabados en este sitio web es confidencial y destinado exclusivamente a las finalidades indicadas en esta política.</p>
                </section>
                
                <section>
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">2. Finalidad del Tratamiento de Datos</h2>
                    <p className="text-gray-400">Los datos que nos proporcionas libremente a través de nuestros formularios (nombre, correo electrónico, mensaje, etc.) se guardan y protegen con la única finalidad de:</p>
                    <ul className="list-disc pl-6 mt-4 space-y-3 text-gray-400">
                        <li>Garantizar el acceso y funcionamiento óptimo de las herramientas y utilidades de la plataforma.</li>
                        <li>Atender solicitudes de soporte, dudas técnicas de la comunidad y propuestas de colaboración comercial.</li>
                        <li>Enviar comunicaciones técnicas, nuevos recursos y novedades estrictamente ligadas al ecosistema de la Impresión 3D si así lo has solicitado.</li>
                    </ul>
                </section>

                <section id="cookies">
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">3. Política de Cookies</h2>
                    <p className="text-gray-400"><strong>Siempre activas:</strong> guardamos en tu dispositivo lo necesario para que la web funcione: tu decisión sobre las cookies, el minuto por el que vas en cada vídeo, tus apuntes y la sesión si entras con tu cuenta. También contamos las visitas de forma anónima, sin guardar nada en tu dispositivo ni poder reconocerte.</p>
                    <p className="text-gray-400 mt-4"><strong>Solo si las aceptas:</strong></p>
                    <ul className="list-disc pl-6 mt-4 space-y-3 text-gray-400">
                        <li><strong>Google Analytics</strong> (Google): mide las visitas y el uso de la web con cookies como <code>_ga</code>.</li>
                        <li><strong>Estadísticas propias</strong>: un identificador de visitante, el tipo de dispositivo, la procedencia, las páginas y los vídeos que abres, y tu país y ciudad aproximados. Para obtener la ubicación se consulta tu dirección IP en el servicio ipwho.is.</li>
                        <li><strong>YouTube</strong> (Google): el reproductor puede usar cookies para medir las reproducciones y personalizar los anuncios. Si las rechazas, los vídeos se cargan en el modo de privacidad mejorada de YouTube, con anuncios sin personalizar.</li>
                    </ul>
                    <p className="text-gray-400 mt-4">Google explica cómo trata estos datos en <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a>. Rechazarlas no limita el uso de la web y puedes cambiar de opinión cuando quieras.</p>
                    <button type="button" onClick={openCookieSettings} className="mt-5 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-base font-bold rounded-lg transition-colors cursor-pointer">Configurar cookies</button>
                </section>
                
                <section id="google-youtube">
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">4. Inicio de sesión con Google y datos de YouTube</h2>
                    <p className="text-gray-400">Algunas herramientas de Capa Cero (teleprompter, editor y otras) son exclusivas para miembros del canal de YouTube. Para comprobarlo puedes iniciar sesión con tu cuenta de Google. Esta web utiliza los <strong>servicios de la API de YouTube</strong> y, al usarla, aceptas las <a className="underline" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">Condiciones de Servicio de YouTube</a>. La política de privacidad de Google está en <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a>.</p>
                    <p className="text-gray-400 mt-4"><strong>Qué datos recibimos de tu cuenta de Google:</strong> tu dirección de correo, tu nombre, tu foto de perfil y el identificador de tu canal de YouTube (solo para comprobar si eres miembro). No accedemos a tus vídeos, suscripciones, comentarios ni a ningún otro dato de tu cuenta.</p>
                    <p className="text-gray-400 mt-4"><strong>Para qué los usamos:</strong> únicamente para identificarte, comprobar si eres miembro del canal y darte acceso a las herramientas que te correspondan. No los usamos para publicidad, no los vendemos, no los cedemos a terceros ni los transferimos salvo obligación legal. El uso que hacemos de la información recibida de las API de Google se ajusta a la <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Política de datos de usuario de los servicios de API de Google</a>, incluidos los requisitos de uso limitado.</p>
                    <p className="text-gray-400 mt-4"><strong>Conservación y revocación:</strong> guardamos tu correo, nombre, identificador de canal y nivel de membresía mientras seas miembro o tengas acceso, y los eliminamos si lo solicitas. Puedes revocar el acceso de Capa Cero a tu cuenta en cualquier momento desde <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>. Cuando dejas de ser miembro, se retira tu acceso a las herramientas.</p>
                    {discordLoginVisible() && (
                        <p className="text-gray-400 mt-4"><strong>Si entras con Discord:</strong> recibimos solo tu identificador y tu nombre de Discord, y consultamos qué rol de miembro tienes en el servidor de Capa Cero 3D. No vemos tu correo, tus mensajes ni tus otros servidores. Los guardamos con el mismo fin y durante el mismo tiempo que los de Google. Puedes retirar el permiso en Discord, en Ajustes &gt; Aplicaciones autorizadas.</p>
                    )}
                </section>

                <section id="newsletter">
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">5. Newsletter</h2>
                    <p className="text-gray-400">Si te suscribes, guardamos tu nombre y tu correo. Los usamos solo para enviarte emails de Capa Cero 3D (consejos, vídeos nuevos y la membresía del canal), y la base legal es tu consentimiento, que confirmas desde un email. Los envíos salen de nuestro propio buzón, alojado en IONOS.</p>
                    <p className="text-gray-400 mt-4"><strong className="text-gray-200">Estadísticas de los emails.</strong> Vemos, persona a persona, si abres cada mensaje, con una imagen de un píxel, y qué enlaces pulsas, en cualquier dispositivo donde lo leas. Si te apuntas en el formulario de la web, lo aceptas según esta política. También lo medimos en quienes llegaron a la lista por otra vía, como el formulario del curso. Sirve para saber qué contenidos interesan. No guardamos tu dirección IP ni compartimos estos datos. Dejamos de medirlo cuando te das de baja.</p>
                    <p className="text-gray-400 mt-4">Puedes darte de baja con el enlace que incluye cada email. Si quieres contarnos el motivo, lo guardamos para mejorar; no es obligatorio. Las altas sin confirmar se borran a los 30 días.</p>
                </section>

                <section>
                    <h2 className="text-2xl font-bold text-white mb-4 border-b border-zinc-800 pb-2">6. Conservación y Derechos del Usuario</h2>
                    <p className="text-gray-400">Puedes ejercer tus derechos de Acceso, Rectificación, Cancelación y Oposición en cualquier instante. Cualquier e-mail que recibas por nuestra parte incluirá en su parte inferior un botón directo para darte de baja permanentemente del servicio. Jamás cederemos ni alquilaremos tu información a terceros.</p>
                </section>
            </div>
        </div>
    );
}
