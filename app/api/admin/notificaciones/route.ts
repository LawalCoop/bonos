import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";
import { resolverDestinatarios } from "@/lib/notificaciones";

export const dynamic = "force-dynamic";

// Listado de notificaciones enviadas, con cuantos la recibieron y leyeron.
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const notificaciones = await prisma.notificacion.findMany({
      include: {
        evento: { select: { id: true, nombre: true, slug: true } },
        _count: { select: { destinatarios: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const leidasPorNotificacion = await prisma.notificacionUsuario.groupBy({
      by: ["notificacionId"],
      where: { leida: true },
      _count: { _all: true },
    });
    const leidas = new Map(
      leidasPorNotificacion.map((l) => [l.notificacionId, l._count._all])
    );

    return NextResponse.json(
      notificaciones.map((n) => ({
        ...n,
        totalDestinatarios: n._count.destinatarios,
        totalLeidas: leidas.get(n.id) ?? 0,
      }))
    );
  } catch (error) {
    console.error("Error fetching notificaciones:", error);
    return NextResponse.json(
      { error: "Error al obtener notificaciones" },
      { status: 500 }
    );
  }
}

// Crea la notificacion y la reparte entre los destinatarios que
// correspondan segun la segmentacion elegida.
export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const {
      tipo,
      titulo,
      mensaje,
      eventoId,
      paraTodos,
      paraAsistentes,
      paraAsociados,
      paraNivel,
    } = body;

    if (!tipo || !titulo || !mensaje) {
      return NextResponse.json(
        { error: "Faltan campos requeridos: tipo, titulo y mensaje" },
        { status: 400 }
      );
    }

    const tiposValidos = [
      "EVENTO",
      "GENERAL",
      "CANCELACION",
      "CAMBIO",
      "RECORDATORIO",
    ];
    if (!tiposValidos.includes(tipo)) {
      return NextResponse.json(
        { error: `Tipo invalido. Debe ser uno de: ${tiposValidos.join(", ")}` },
        { status: 400 }
      );
    }

    if (paraAsistentes && !eventoId) {
      return NextResponse.json(
        { error: "Para notificar a asistentes hay que indicar un evento" },
        { status: 400 }
      );
    }

    if (!paraTodos && !paraAsistentes && !paraAsociados && paraNivel == null) {
      return NextResponse.json(
        { error: "Hay que elegir al menos un grupo de destinatarios" },
        { status: 400 }
      );
    }

    const destinatarios = await resolverDestinatarios({
      eventoId,
      paraTodos,
      paraAsistentes,
      paraAsociados,
      paraNivel: paraNivel != null ? Number(paraNivel) : null,
    });

    if (destinatarios.length === 0) {
      return NextResponse.json(
        { error: "Ningun usuario coincide con los criterios elegidos" },
        { status: 400 }
      );
    }

    // La notificacion y su reparto se crean juntas: si falla el reparto
    // no queda una notificacion sin destinatarios.
    const notificacion = await prisma.$transaction(async (tx) => {
      const creada = await tx.notificacion.create({
        data: {
          tipo,
          titulo,
          mensaje,
          eventoId: eventoId || null,
          paraTodos: !!paraTodos,
          paraAsistentes: !!paraAsistentes,
          paraAsociados: !!paraAsociados,
          paraNivel: paraNivel != null ? Number(paraNivel) : null,
          creadaPor: session.user.id!,
        },
      });

      await tx.notificacionUsuario.createMany({
        data: destinatarios.map((usuarioId) => ({
          notificacionId: creada.id,
          usuarioId,
        })),
        skipDuplicates: true,
      });

      return creada;
    });

    return NextResponse.json({
      ...notificacion,
      totalDestinatarios: destinatarios.length,
    });
  } catch (error) {
    console.error("Error creating notificacion:", error);
    return NextResponse.json(
      { error: "Error al crear notificacion" },
      { status: 500 }
    );
  }
}
