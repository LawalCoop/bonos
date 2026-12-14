"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

function useAccion() {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  async function enviar(url: string, body: object) {
    setOcupado(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo completar");
      router.refresh();
      return data;
    } catch (error) {
      alert(error instanceof Error ? error.message : "No se pudo completar");
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, enviar };
}

export function VerificarOrden({ ordenId }: { ordenId?: string }) {
  const { ocupado, enviar } = useAccion();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={ocupado}
      onClick={async () => {
        const r = await enviar("/api/admin/pagos/verificar", { ordenId });
        if (r) alert(`Revisadas: ${r.revisadas}. Aprobadas: ${r.aprobadas}. Con error: ${r.errores}.`);
      }}
    >
      {ocupado ? "Consultando..." : ordenId ? "Verificar" : "Verificar pendientes"}
    </Button>
  );
}

export function DevolverPago({ pagoId }: { pagoId: string }) {
  const { ocupado, enviar } = useAccion();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={ocupado}
      onClick={async () => {
        const motivo = prompt(
          "Esto NO mueve plata: primero devolvela desde el panel del medio de pago (o en mano).\n\n" +
            "Se van a cancelar los bonos. Motivo de la devolución:"
        );
        if (!motivo?.trim()) return;
        const r = await enviar(`/api/admin/pagos/${pagoId}/devolver`, { motivo });
        if (r?.yaUsados) alert(`Atención: ${r.yaUsados} bono(s) ya se habían usado para entrar.`);
      }}
    >
      Marcar devuelto
    </Button>
  );
}
