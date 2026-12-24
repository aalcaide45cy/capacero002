import React, { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { checkEmail } from '../utils/emailCheck';

/**
 * Aviso de email mal escrito, con la corrección a un toque.
 * `email` es lo que hay en el campo; `leave` va en su onBlur y `stop()`, al enviar: devuelve true si hay que parar.
 */
export function useEmailHint(email, setEmail) {
  const [shown, setShown] = useState(false);
  const [accepted, setAccepted] = useState(''); // sospechosa, pero la persona dice que está bien
  const issue = email === accepted ? null : checkEmail(email);

  // Mientras escribe no se molesta: sale al parar un momento, al salir del campo o al enviar.
  useEffect(() => {
    setShown(false);
    // Un email a medias no es un error: al parar de escribir solo se avisa si ya se sabe la corrección.
    if (!checkEmail(email)?.suggestion) return undefined;
    const timer = setTimeout(() => setShown(true), 1200);
    return () => clearTimeout(timer);
  }, [email]);

  return {
    leave: () => setShown(true),
    stop: () => {
      if (!issue) return false;
      setShown(true);
      return true;
    },
    hint: shown && issue ? (
      <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-400/70 bg-amber-400/10 px-3.5 py-3 text-sm text-amber-100 text-left">
        <AlertTriangle className="w-5 h-5 mt-0.5 text-amber-400 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {issue.suggestion ? (
            <>
              <p>¿Querías decir <strong className="text-white break-all">{issue.suggestion}</strong>?</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setEmail(issue.suggestion)} className="min-h-11 rounded-lg bg-amber-400 px-4 py-2 font-bold text-zinc-950 hover:bg-amber-300 cursor-pointer">Sí, corregir</button>
                {!issue.sure && <button type="button" onClick={() => setAccepted(email)} className="min-h-11 px-3 py-2 text-amber-100 underline cursor-pointer">No, está bien</button>}
              </div>
            </>
          ) : <p>Revisa el email: parece que está mal escrito.</p>}
        </div>
      </div>
    ) : null,
  };
}
