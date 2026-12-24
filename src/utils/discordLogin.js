// Botón «Entrar con Discord» (puerta de las herramientas, /herramientas y apartado de privacidad).
// Oculto hasta que Alfonso lo apruebe: poner SHOW_DISCORD_LOGIN = true para publicarlo.
// Mientras tanto solo se ve añadiendo ?discord=1 a la dirección.
const SHOW_DISCORD_LOGIN = false;

export const discordLoginVisible = () => SHOW_DISCORD_LOGIN || new URLSearchParams(window.location.search).get('discord') === '1';
