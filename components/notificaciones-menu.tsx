"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Bell, Loader2 } from "lucide-react";

type Notificacion = {
  id: string;
  leida: boolean;
  createdAt: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  evento: { nombre: string; slug: string } | null;
};

const COLOR_POR_TIPO: Record<string, string> = {
  CANCELACION: "text-red-600 dark:text-red-400",
  CAMBIO: "text-amber-600 dark:text-amber-400",
  RECORDATORIO: "text-blue-600 dark:text-blue-400",
  EVENTO: "text-pink-600 dark:text-pink-400",
  GENERAL: "text-gray-600 dark:text-gray-400",
};

function tiempoRelativo(fecha: string) {
  const min = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const hs = Math.floor(min / 60);
  if (hs < 24) return `hace ${hs} h`;
  const dias = Math.floor(hs / 24);
  if (dias < 30) return `hace ${dias} d`;
  return new Date(fecha).toLocaleDateString("es-AR");
}

export function NotificacionesMenu() {
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [cargadoUnaVez, setCargadoUnaVez] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setCargando(true);
      const res = await fetch("/api/notificaciones?limite=15");
      if (!res.ok) return;
      const data = await res.json();
      setNotificaciones(data.notificaciones ?? []);
      setNoLeidas(data.noLeidas ?? 0);
      setCargadoUnaVez(true);
    } catch {
      // Silencioso: la campanita no debe romper el header.
    } finally {
      setCargando(false);
    }
  }, []);

  // Al montar solo se busca el contador; el detalle se trae al abrir.
  useEffect(() => {
    cargar();
  }, [cargar]);

  const marcarTodas = async () => {
    setNoLeidas(0);
    setNotificaciones((prev) => prev.map((n) => ({ ...n, leida: true })));
    await fetch("/api/notificaciones/leer-todas", { method: "POST" }).catch(
      () => {}
    );
  };

  const marcarUna = async (id: string) => {
    setNotificaciones((prev) =>
      prev.map((n) => (n.id === id ? { ...n, leida: true } : n))
    );
    setNoLeidas((n) => Math.max(0, n - 1));
    await fetch(`/api/notificaciones/${id}`, { method: "PATCH" }).catch(
      () => {}
    );
  };

  return (
    <DropdownMenu
      onOpenChange={(abierto) => {
        if (abierto && cargadoUnaVez) cargar();
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={
            noLeidas > 0
              ? `Notificaciones, ${noLeidas} sin leer`
              : "Notificaciones"
          }
        >
          <Bell className="h-5 w-5" />
          {noLeidas > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-pink-600 text-white text-[10px] font-bold">
              {noLeidas > 9 ? "9+" : noLeidas}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-80" align="end">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0">Notificaciones</DropdownMenuLabel>
          {noLeidas > 0 && (
            <button
              onClick={marcarTodas}
              className="text-xs text-pink-600 dark:text-pink-400 hover:underline"
            >
              Marcar todas como leídas
            </button>
          )}
        </div>
        <DropdownMenuSeparator />

        {cargando && notificaciones.length === 0 ? (
          <div className="p-6 text-center">
            <Loader2 className="h-5 w-5 mx-auto animate-spin opacity-50" />
          </div>
        ) : notificaciones.length === 0 ? (
          <div className="p-4 text-center text-sm text-muted-foreground">
            <Bell className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p>No tenés notificaciones nuevas</p>
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {notificaciones.map((n) => {
              const contenido = (
                <div
                  className={`px-3 py-2.5 border-b last:border-b-0 border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 ${
                    n.leida ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {!n.leida && (
                      <span className="mt-1.5 w-2 h-2 rounded-full bg-pink-600 shrink-0" />
                    )}
                    <div className={n.leida ? "pl-4" : ""}>
                      <p
                        className={`text-sm font-medium ${
                          COLOR_POR_TIPO[n.tipo] ?? ""
                        }`}
                      >
                        {n.titulo}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                        {n.mensaje}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {tiempoRelativo(n.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );

              return (
                <div key={n.id} onClick={() => !n.leida && marcarUna(n.id)}>
                  {n.evento ? (
                    <Link href={`/eventos/${n.evento.slug}`}>{contenido}</Link>
                  ) : (
                    contenido
                  )}
                </div>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
