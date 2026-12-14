import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isAdmin } from '@/lib/admin'
import { prisma } from '@/lib/prisma'
import { getConfig, invalidateConfigCache } from '@/lib/config'

export const dynamic = 'force-dynamic'

/**
 * GET /api/admin/configuracion
 * Obtiene la configuración completa (incluye datos sensibles)
 * Solo para admins
 */
export async function GET() {
  try {
    const session = await auth()

    if (!session?.user?.rol || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const config = await getConfig()

    return NextResponse.json(config)
  } catch (error) {
    console.error('Error al obtener configuración:', error)
    return NextResponse.json(
      { error: 'Error al obtener configuración' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/admin/configuracion
 * Actualiza la configuración del sitio
 * Solo para admins
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await auth()

    if (!session?.user?.rol || !isAdmin(session.user.rol)) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const body = await req.json()

    // Obtener la configuración actual
    const currentConfig = await getConfig()

    // Filtrar solo los campos actualizables (excluir id, createdAt, updatedAt)
    const { id, createdAt, updatedAt, ...updateData } = body

    // Actualizar la configuración
    const updatedConfig = await prisma.configuracion.update({
      where: { id: currentConfig.id },
      data: updateData,
    })

    // Invalidar caché
    invalidateConfigCache()

    return NextResponse.json(updatedConfig)
  } catch (error) {
    console.error('❌ Error al actualizar configuración:', error)
    return NextResponse.json(
      { error: 'Error al actualizar configuración', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
