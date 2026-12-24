import React, { Suspense, lazy, useState } from 'react';

const loaders = [];

/**
 * Ventana que se descarga aparte para que la portada cargue antes. Se monta la primera vez que se abre
 * y sigue montada después, como si estuviera siempre en la página.
 */
export function lazyModal(load) {
  loaders.push(load);
  const Modal = lazy(load);
  return function LazyModal(props) {
    const [wasOpened, setWasOpened] = useState(props.isOpen);
    if (props.isOpen && !wasOpened) setWasOpened(true);
    return wasOpened ? <Suspense fallback={null}><Modal {...props} /></Suspense> : null;
  };
}

/** Descarga las ventanas cuando la página ya está cargada y en reposo: al pulsar, abren al momento. */
export function preloadModals() {
  const run = () => loaders.forEach((load) => load().catch(() => {}));
  const whenIdle = () => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 5000 }) : setTimeout(run, 2000));
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });
}
