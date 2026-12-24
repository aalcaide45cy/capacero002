// Cuándo sale la ventana de la guía: en cada visita y cada vez que se actualiza la página, hasta que la persona se apunta. En el navegador solo se recuerda eso.
const KEY = 'capacero_newsletter_popup';

export function popupAllowed() {
  try {
    return localStorage.getItem(KEY) !== 'done';
  } catch {
    return false; // sin almacenamiento también saldría a quien ya se ha apuntado
  }
}

export const stopPopup = () => { try { localStorage.setItem(KEY, 'done'); } catch { /* sin almacenamiento no se muestra */ } };

/** Segundos en la página antes de que salga. Nunca al entrar: Google penaliza las ventanas que tapan la página nada más llegar. */
export const POPUP_AFTER = 8;
