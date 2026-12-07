import type { BusinessProfile, BusinessProfileDraft } from '@/data/entities/BusinessProfile'
import { BusinessMode, businessModeToDatabase } from '@/data/enums/BusinessMode'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { BusinessProfileMapper, type BusinessFontSupabaseRow, type BusinessSupabaseRow, type ColorSupabaseRow, type ResourceSupabaseRow, type ScheduleSupabaseRow, type VisualSupabaseRow } from '@/data/mappers/supabase/BusinessProfileMapper'
import type { BusinessProfileRepository } from '@/data/repositories/BusinessProfileRepository'

const bucketName = 'business-assets'

function clean(value: string): string | null {
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function fileExtension(file: File): string {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'jpeg') return 'jpg'
  return extension && /^[a-z0-9]+$/.test(extension) ? extension : 'jpg'
}

export class SupabaseBusinessProfileRepository implements BusinessProfileRepository {
  async get(): Promise<BusinessProfile | null> {
    const { data: business, error: businessError } = await supabase
      .from('Negocios')
      .select('*')
      .order('fechaRegistro', { ascending: true })
      .limit(1)
      .maybeSingle()

    if (businessError) throw businessError
    if (!business) return null

    const [schedulesResult, visualResult, colorsResult, resourcesResult] = await Promise.all([
      supabase.from('HorariosNegocios').select('diaSemana, abierto, horaApertura, horaCierre').eq('negocioId', business.id).order('diaSemana'),
      supabase.from('IdentidadesVisualesNegocios').select('colorPrincipal, colorSecundario, colorAdicional, fuenteTitulosId, fuenteSubtitulosId, fuenteTextosId').eq('negocioId', business.id).maybeSingle(),
      supabase.from('ColoresIdentidadVisualNegocios').select('id, color, esPrincipal, orden').eq('negocioId', business.id).order('orden'),
      supabase.from('RecursosVisualesNegocios').select('id, tipo, estado, nombre, url, ubicacionRecurso, esPrincipal, orden').eq('negocioId', business.id).eq('estado', 'ACTIVE').order('orden'),
    ])

    if (schedulesResult.error) throw schedulesResult.error
    if (visualResult.error) throw visualResult.error
    if (colorsResult.error && colorsResult.error.code !== '42P01') throw colorsResult.error
    if (resourcesResult.error) throw resourcesResult.error
    const selectedFontIds = [
      visualResult.data?.fuenteTitulosId,
      visualResult.data?.fuenteSubtitulosId,
      visualResult.data?.fuenteTextosId,
    ].filter((fontId): fontId is string => Boolean(fontId))
    const fontsResult = selectedFontIds.length > 0
      ? await supabase.from('FuentesTipograficas').select('id, negocioId, proveedor, claveProveedor, nombre, familiaCss, variantes:VariantesFuentes(id, peso, estilo, formato, rutaStorage)').eq('negocioId', business.id).eq('estado', 'ACTIVE').in('id', selectedFontIds)
      : { data: [], error: null }
    if (fontsResult.error) throw fontsResult.error

    return BusinessProfileMapper.toEntity(
      business as BusinessSupabaseRow,
      (schedulesResult.data ?? []) as ScheduleSupabaseRow[],
      visualResult.data as VisualSupabaseRow | null,
      (colorsResult.error ? [] : colorsResult.data ?? []) as ColorSupabaseRow[],
      (resourcesResult.data ?? []) as ResourceSupabaseRow[],
      (fontsResult.data ?? []) as BusinessFontSupabaseRow[],
    )
  }

  async save(input: BusinessProfileDraft): Promise<BusinessProfile> {
    const current = await this.get()
    const businessData = {
      nombre: input.name.trim(),
      actividadComercial: input.activity.trim(),
      eslogan: clean(input.slogan),
      descripcion: clean(input.description),
      modoComercial: businessModeToDatabase[input.businessMode],
      whatsapp: clean(input.whatsapp),
      instagram: clean(input.instagram),
      facebook: clean(input.facebook),
      tiktok: clean(input.tiktok),
      telefono: clean(input.phone),
      correo: clean(input.email),
      sitioWeb: clean(input.website),
      direccionComercial: input.businessMode === BusinessMode.VIRTUAL ? null : clean(input.address),
    }

    let businessId = current?.id
    if (businessId) {
      const { error } = await supabase.from('Negocios').update(businessData).eq('id', businessId)
      if (error) throw error
    } else {
      businessId = crypto.randomUUID()
      const { error } = await supabase.from('Negocios').insert({ id: businessId, ...businessData })
      if (error) throw error
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      const { data: user, error: userError } = await supabase
        .from('Usuarios')
        .select('id')
        .eq('authUserId', authData.user.id)
        .single()
      if (userError) throw userError
      const { data: member, error: memberError } = await supabase
        .from('MiembrosNegocios')
        .select('id')
        .eq('usuarioId', user.id)
        .limit(1)
        .single()
      if (memberError) throw memberError
      const { error: relationError } = await supabase.from('RelacionNegociosMiembros').insert({
        miembroNegocioId: member.id,
        negocioId: businessId,
      })
      if (relationError) throw relationError
    }

    const colors = input.visualIdentity.colors
      .map((color, index) => ({ ...color, value: color.value.trim().toUpperCase(), order: index }))
      .filter((color) => color.value.length > 0)
    const primaryColor = colors.find((color) => color.isPrimary) ?? colors[0]
    if (!primaryColor) throw new Error('Debes agregar al menos un color principal')
    const normalizedColors = colors.map((color, index) => ({ ...color, isPrimary: color.id === primaryColor.id, order: index }))

    const { error: visualError } = await supabase.from('IdentidadesVisualesNegocios').upsert({
      negocioId: businessId,
      colorPrincipal: primaryColor.value,
      colorSecundario: normalizedColors.filter((color) => !color.isPrimary)[0]?.value ?? null,
      colorAdicional: normalizedColors.filter((color) => !color.isPrimary)[1]?.value ?? null,
      fuenteTitulosId: input.visualIdentity.typography.titleFontId,
      fuenteSubtitulosId: input.visualIdentity.typography.subtitleFontId,
      fuenteTextosId: input.visualIdentity.typography.bodyFontId,
    }, { onConflict: 'negocioId' })
    if (visualError) throw visualError

    const { error: deleteColorsError } = await supabase.from('ColoresIdentidadVisualNegocios').delete().eq('negocioId', businessId)
    if (deleteColorsError?.code !== '42P01') {
      if (deleteColorsError) throw deleteColorsError
      const { error: colorsError } = await supabase.from('ColoresIdentidadVisualNegocios').insert(normalizedColors.map((color) => ({
        negocioId: businessId,
        color: color.value,
        esPrincipal: color.isPrimary,
        orden: color.order,
      })))
      if (colorsError && colorsError.code !== '42P01') throw colorsError
    }

    const schedules = input.schedules.map((schedule) => ({
      negocioId: businessId,
      diaSemana: schedule.dayOfWeek,
      abierto: schedule.open,
      horaApertura: schedule.open ? schedule.openTime : null,
      horaCierre: schedule.open ? schedule.closeTime : null,
    }))
    const { error: scheduleError } = await supabase.from('HorariosNegocios').upsert(schedules, { onConflict: 'negocioId,diaSemana' })
    if (scheduleError) throw scheduleError

    if (input.visualIdentity.logoFiles.length > 0) {
      await this.saveLogos(businessId, input.visualIdentity.logoFiles)
    }

    const saved = await this.get()
    if (!saved) throw new Error('No se pudo recuperar el negocio actualizado')
    return saved
  }

  private async saveLogos(businessId: string, files: File[]): Promise<void> {
    const existingResult = await supabase
      .from('RecursosVisualesNegocios')
      .select('id, esPrincipal, ubicacionRecurso')
      .eq('negocioId', businessId)
      .eq('tipo', 'LOGO')
      .eq('estado', 'ACTIVE')
      .order('orden')
    if (existingResult.error) throw existingResult.error

    const hasPrimary = (existingResult.data ?? []).some((resource) => resource.esPrincipal)
    for (const [index, file] of files.entries()) {
      if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
        throw new Error('El logotipo debe ser PNG, JPG o SVG')
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('El logotipo no puede superar 5 MB')
      }

      const resourceLocation = `${businessId}/logo-${crypto.randomUUID()}.${fileExtension(file)}`
      const { error: uploadError } = await supabase.storage.from(bucketName).upload(resourceLocation, file, {
        contentType: file.type,
        upsert: false,
        cacheControl: '3600',
      })
      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(resourceLocation)
      const { error } = await supabase.from('RecursosVisualesNegocios').insert({
        negocioId: businessId,
        tipo: 'LOGO' as const,
        estado: 'ACTIVE' as const,
        nombre: file.name,
        url: publicUrlData.publicUrl,
        ubicacionRecurso: resourceLocation,
        esPrincipal: !hasPrimary && index === 0,
        orden: (existingResult.data?.length ?? 0) + index,
      })
      if (error) throw error
    }
  }

  async deleteVisualResource(resourceId: string): Promise<BusinessProfile> {
    const { error } = await supabase
      .from('RecursosVisualesNegocios')
      .update({ estado: 'DELETED', esPrincipal: false })
      .eq('id', resourceId)
      .eq('estado', 'ACTIVE')
    if (error) throw error

    const currentProfile = await this.get()
    if (!currentProfile) throw new Error('No se pudo recuperar el negocio actualizado')
    const { data: activePrimary } = await supabase
      .from('RecursosVisualesNegocios')
      .select('id')
      .eq('negocioId', currentProfile.id)
      .eq('tipo', 'LOGO')
      .eq('estado', 'ACTIVE')
      .eq('esPrincipal', true)
      .maybeSingle()
    if (!activePrimary) {
      const { data: nextLogo, error: nextLogoError } = await supabase
        .from('RecursosVisualesNegocios')
        .select('id')
        .eq('negocioId', currentProfile.id)
        .eq('tipo', 'LOGO')
        .eq('estado', 'ACTIVE')
        .order('orden')
        .limit(1)
        .maybeSingle()
      if (nextLogoError) throw nextLogoError
      if (nextLogo) {
        const { error: promoteError } = await supabase
          .from('RecursosVisualesNegocios')
          .update({ esPrincipal: true })
          .eq('id', nextLogo.id)
        if (promoteError) throw promoteError
      }
    }

    const profile = await this.get()
    if (!profile) throw new Error('No se pudo recuperar el negocio actualizado')
    return profile
  }
}
