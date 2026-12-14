"use client";

import { useEffect, useState } from "react";

type Props = {
  imagenes: string[];
  /** Segundos que dura cada imagen antes de pasar a la siguiente. */
  intervalo?: number;
};

/**
 * Fondo del hero: rota entre las fotos de los eventos con un crossfade
 * lento. Si la persona tiene activado "reducir movimiento" en el sistema,
 * se queda con una sola imagen fija.
 */
export function HeroFondo({ imagenes, intervalo = 6 }: Props) {
  const [actual, setActual] = useState(0);
  const [animar, setAnimar] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setAnimar(!mq.matches);
    const onChange = () => setAnimar(!mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!animar || imagenes.length < 2) return;
    const t = setInterval(
      () => setActual((i) => (i + 1) % imagenes.length),
      intervalo * 1000
    );
    return () => clearInterval(t);
  }, [animar, imagenes.length, intervalo]);

  if (imagenes.length === 0) return null;

  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {imagenes.map((src, i) => (
        <div
          key={src + i}
          className="absolute inset-0 bg-cover bg-center transition-opacity duration-[2000ms] ease-in-out"
          style={{
            backgroundImage: `url(${src})`,
            opacity: i === actual ? 1 : 0,
          }}
        />
      ))}

      {/* Capa de contraste: sin esto el texto no se lee sobre fotos claras */}
      <div className="absolute inset-0 bg-background/75 dark:bg-background/80" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-transparent to-background" />
    </div>
  );
}
