import type {
  BusinessProfile,
  BusinessSchedule,
  BusinessVisualResource,
} from '@/data/entities/BusinessProfile'
import { BusinessMode, databaseToBusinessMode } from '@/data/enums/BusinessMode'

export type BusinessSupabaseRow = {
  id: string
  nombre: string
  actividadComercial: string
  eslogan: string | null
  descripcion: string | null
  modoComercial: 'PHYSICAL' | 'VIRTUAL' | 'PHYSICAL_AND_VIRTUAL'
  whatsapp: string | null
  instagram: string | null
  facebook: string | null
  tiktok: string | null
  telefono: string | null
  correo: string | null
  sitioWeb: string | null
  direccionComercial: string | null
  fechaRegistro: string
}

export type ScheduleSupabaseRow = {
  diaSemana: number
  abierto: boolean
  horaApertura: string | null
  horaCierre: string | null
}

export type VisualSupabaseRow = {
  colorPrincipal: string | null
  colorSecundario: string | null
  colorAdicional: string | null
}

export type ResourceSupabaseRow = {
  id: string
  tipo: 'LOGO' | 'FOTOGRAFIA'
  estado: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | 'DELETED'
  nombre: string | null
  url: string
  ubicacionRecurso: string | null
  esPrincipal: boolean
  orden: number
}

function optionalValue(value: string | null): string {
  return value ?? ''
}

export class BusinessProfileMapper {
  static toEntity(
    business: BusinessSupabaseRow,
    schedules: ScheduleSupabaseRow[],
    visual: VisualSupabaseRow | null,
    resources: ResourceSupabaseRow[],
  ): BusinessProfile {
    const normalizedSchedules: BusinessSchedule[] = Array.from({ length: 7 }, (_, index) => {
      const row = schedules.find((schedule) => schedule.diaSemana === index + 1)
      return {
        dayOfWeek: (index + 1) as BusinessSchedule['dayOfWeek'],
        open: row?.abierto ?? false,
        openTime: row?.horaApertura?.slice(0, 5) ?? '08:00',
        closeTime: row?.horaCierre?.slice(0, 5) ?? '19:00',
      }
    })

    const mappedResources: BusinessVisualResource[] = resources.map((resource) => ({
      id: resource.id,
      type: resource.tipo,
      status: resource.estado,
      name: resource.nombre,
      url: resource.url,
      resourceLocation: resource.ubicacionRecurso,
      isPrimary: resource.esPrincipal,
      order: resource.orden,
    }))

    return {
      id: business.id,
      name: business.nombre,
      activity: business.actividadComercial,
      slogan: optionalValue(business.eslogan),
      description: optionalValue(business.descripcion),
      businessMode: databaseToBusinessMode[business.modoComercial] ?? BusinessMode.PHYSICAL,
      whatsapp: optionalValue(business.whatsapp),
      instagram: optionalValue(business.instagram),
      facebook: optionalValue(business.facebook),
      tiktok: optionalValue(business.tiktok),
      phone: optionalValue(business.telefono),
      email: optionalValue(business.correo),
      website: optionalValue(business.sitioWeb),
      address: optionalValue(business.direccionComercial),
      schedules: normalizedSchedules,
      visualIdentity: {
        primaryColor: visual?.colorPrincipal ?? '',
        secondaryColor: visual?.colorSecundario ?? '',
        additionalColor: visual?.colorAdicional ?? '',
        logoUrl: mappedResources.find((resource) => resource.type === 'LOGO' && resource.isPrimary)?.url ?? null,
      },
      resources: mappedResources,
      registeredAt: business.fechaRegistro,
    }
  }
}
