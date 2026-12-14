"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Bell, Send, Trash2, Loader2, Users, Check } from "lucide-react";

type EventoResumen = { id: string; nombre: string; slug: string; fecha: string };

type Notificacion = {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  createdAt: string;
  evento: { id: string; nombre: string; slug: string } | null;
  paraTodos: boolean;
  paraAsistentes: boolean;
  paraAsociados: boolean;
  paraNivel: number | null;
  totalDestinatarios: number;
  totalLeidas: number;
};

const TIPOS = [
  { valor: "GENERAL", label: "General" },
  { valor: "EVENTO", label: "Evento" },
  { valor: "RECORDATORIO", label: "Recordatorio" },
  { valor: "CAMBIO", label: "Cambio" },
  { valor: "CANCELACION", label: "Cancelación" },
];

const COLOR_TIPO: Record<string, string> = {
  CANCELACION: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  CAMBIO: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  RECORDATORIO: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  EVENTO: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300",
  GENERAL: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

export default function NotificacionesPage() {
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [eventos, setEventos] = useState<EventoResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const [form, setForm] = useState({
    tipo: "GENERAL",
    titulo: "",
    mensaje: "",
    eventoId: "",
    paraTodos: false,
    paraAsistentes: false,
    paraAsociados: false,
    usarNivel: false,
    paraNivel: "1",
  });

  useEffect(() => {
    fetchNotificaciones();
    fetchEventos();
  }, []);

  const fetchNotificaciones = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/notificaciones");
      if (res.ok) setNotificaciones(await res.json());
    } finally {
      setLoading(false);
    }
  };

  const fetchEventos = async () => {
    const res = await fetch("/api/admin/eventos");
    if (res.ok) {
      const data = await res.json();
      setEventos(Array.isArray(data) ? data : data.eventos || []);
    }
  };

  const handleEnviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setExito(null);
    setEnviando(true);
    try {
      const res = await fetch("/api/admin/notificaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: form.tipo,
          titulo: form.titulo,
          mensaje: form.mensaje,
          eventoId: form.eventoId || null,
          paraTodos: form.paraTodos,
          paraAsistentes: form.paraAsistentes,
          paraAsociados: form.paraAsociados,
          paraNivel: form.usarNivel ? Number(form.paraNivel) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo enviar");
        return;
      }
      setExito(
        `Enviada a ${data.totalDestinatarios} ${
          data.totalDestinatarios === 1 ? "persona" : "personas"
        }`
      );
      setForm({
        tipo: "GENERAL",
        titulo: "",
        mensaje: "",
        eventoId: "",
        paraTodos: false,
        paraAsistentes: false,
        paraAsociados: false,
        usarNivel: false,
        paraNivel: "1",
      });
      fetchNotificaciones();
    } finally {
      setEnviando(false);
    }
  };

  const handleEliminar = async (id: string) => {
    if (!confirm("¿Eliminar esta notificación? Desaparece de quienes la recibieron."))
      return;
    const res = await fetch(`/api/admin/notificaciones/${id}`, {
      method: "DELETE",
    });
    if (res.ok) fetchNotificaciones();
  };

  const destinatariosTexto = (n: Notificacion) => {
    const partes: string[] = [];
    if (n.paraTodos) partes.push("Todes");
    if (n.paraAsistentes) partes.push(`Asistentes${n.evento ? ` a ${n.evento.nombre}` : ""}`);
    if (n.paraAsociados) partes.push("Socies");
    if (n.paraNivel != null) partes.push(`Nivel ${n.paraNivel}+`);
    return partes.join(" · ") || "—";
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <Bell className="h-6 w-6 text-pink-600" />
        <h1 className="text-2xl font-bold">Notificaciones</h1>
      </div>

      <form
        onSubmit={handleEnviar}
        className="rounded-lg border border-gray-200 dark:border-gray-800 p-4 md:p-6 mb-8 space-y-4"
      >
        <h2 className="font-semibold">Nueva notificación</h2>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="tipo">Tipo</Label>
            <select
              id="tipo"
              value={form.tipo}
              onChange={(e) => setForm({ ...form, tipo: e.target.value })}
              className="w-full h-10 px-3 rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950"
            >
              {TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="eventoId">Evento (opcional)</Label>
            <select
              id="eventoId"
              value={form.eventoId}
              onChange={(e) => setForm({ ...form, eventoId: e.target.value })}
              className="w-full h-10 px-3 rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950"
            >
              <option value="">Sin evento asociado</option>
              {eventos.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="titulo">Título *</Label>
          <Input
            id="titulo"
            value={form.titulo}
            onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            placeholder="Cambio de horario"
            required
            maxLength={120}
          />
        </div>

        <div>
          <Label htmlFor="mensaje">Mensaje *</Label>
          <textarea
            id="mensaje"
            value={form.mensaje}
            onChange={(e) => setForm({ ...form, mensaje: e.target.value })}
            rows={3}
            required
            className="w-full px-3 py-2 rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950"
            placeholder="El evento empieza una hora más tarde de lo previsto."
          />
        </div>

        <div className="border-t border-gray-200 dark:border-gray-800 pt-4">
          <Label>¿A quiénes?</Label>
          <p className="text-sm text-gray-500 mb-3">
            Podés combinar criterios. Quien cumpla cualquiera la recibe una sola vez.
          </p>

          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.paraTodos}
                onChange={(e) => setForm({ ...form, paraTodos: e.target.checked })}
                className="w-4 h-4"
              />
              <span>Todas las personas registradas</span>
            </label>

            <label className={`flex items-center gap-2 ${form.paraTodos ? "opacity-40" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                disabled={form.paraTodos}
                checked={form.paraAsistentes}
                onChange={(e) => setForm({ ...form, paraAsistentes: e.target.checked })}
                className="w-4 h-4"
              />
              <span>
                Quienes compraron bono del evento elegido
                {form.paraAsistentes && !form.eventoId && (
                  <span className="text-red-600 text-sm"> — falta elegir el evento</span>
                )}
              </span>
            </label>

            <label className={`flex items-center gap-2 ${form.paraTodos ? "opacity-40" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                disabled={form.paraTodos}
                checked={form.paraAsociados}
                onChange={(e) => setForm({ ...form, paraAsociados: e.target.checked })}
                className="w-4 h-4"
              />
              <span>Socies de la biblioteca</span>
            </label>

            <label className={`flex items-center gap-2 ${form.paraTodos ? "opacity-40" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                disabled={form.paraTodos}
                checked={form.usarNivel}
                onChange={(e) => setForm({ ...form, usarNivel: e.target.checked })}
                className="w-4 h-4"
              />
              <span>Desde nivel</span>
              <select
                disabled={form.paraTodos || !form.usarNivel}
                value={form.paraNivel}
                onChange={(e) => setForm({ ...form, paraNivel: e.target.value })}
                className="h-8 px-2 rounded-md border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 disabled:opacity-40"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span className="text-sm text-gray-500">o más</span>
            </label>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        )}
        {exito && (
          <p className="text-sm text-green-600 dark:text-green-400 flex items-center gap-1">
            <Check className="h-4 w-4" /> {exito}
          </p>
        )}

        <Button type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enviando...
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" /> Enviar notificación
            </>
          )}
        </Button>
      </form>

      <h2 className="font-semibold mb-3">Enviadas</h2>

      {loading ? (
        <Loader2 className="h-5 w-5 animate-spin opacity-50" />
      ) : notificaciones.length === 0 ? (
        <p className="text-gray-500">Todavía no enviaste ninguna.</p>
      ) : (
        <div className="space-y-3">
          {notificaciones.map((n) => (
            <div
              key={n.id}
              className="rounded-lg border border-gray-200 dark:border-gray-800 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <Badge className={COLOR_TIPO[n.tipo]}>{n.tipo}</Badge>
                    <h3 className="font-medium">{n.titulo}</h3>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                    {n.mensaje}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {destinatariosTexto(n)}
                    </span>
                    <span>
                      {n.totalLeidas} de {n.totalDestinatarios} leídas
                    </span>
                    <span>
                      {new Date(n.createdAt).toLocaleString("es-AR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => handleEliminar(n.id)}
                  aria-label="Eliminar notificación"
                >
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
