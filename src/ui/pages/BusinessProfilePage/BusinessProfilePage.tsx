import { useState } from 'react'
import type { ReactNode } from 'react'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import { useImageTone } from '@/ui/hooks/useImageTone'
import {
  ArrowLeft2,
  ArrowRight,
  Image,
  ImagePlus,
  MapPoint,
  Plus,
  Store,
  User,
  Wallet,
} from 'reicon-react'

type BusinessProfilePageProps = {
  profile: BusinessProfile
  onHome: () => void
  onEdit: () => void
  onEditVisual: () => void
  onEditSection: (section: 'general' | 'contact' | 'location' | 'resources' | 'payments') => void
}

const commercialLinks = [
  { title: 'Datos del negocio', description: 'Nombre, actividad y descripción', icon: Store, section: 'general' as const },
  { title: 'Contacto y redes sociales', description: 'WhatsApp, Instagram y otros canales', icon: User, section: 'contact' as const },
  { title: 'Ubicación y horarios', description: 'Dirección y atención al público', icon: MapPoint, section: 'location' as const },
  { title: 'Recursos visuales', description: 'Identidad visual de tu negocio', icon: Image, section: 'resources' as const },
  { title: 'Métodos de pago', description: 'Pago móvil y transferencias', icon: Wallet, section: 'payments' as const },
]

export function BusinessProfilePage({ profile, onHome, onEdit, onEditVisual, onEditSection }: BusinessProfilePageProps) {
  const [isExiting, setIsExiting] = useState(false)
  const logoResources = profile.resources.filter((resource) => resource.type === 'LOGO' && resource.status === 'ACTIVE')

  const handleBack = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onHome, 280)
  }

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper pb-8 text-ink`}>
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-10">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-xl font-bold tracking-[-0.03em] sm:text-2xl">Mi negocio</h1>
        </header>

        <section className="mt-4 rounded-3xl bg-neutral p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-ink text-paper">
              {profile.visualIdentity.logoUrl
                ? <img src={profile.visualIdentity.logoUrl} alt={`Logotipo de ${profile.name}`} className="h-full w-full rounded-2xl object-contain p-2" />
                : <Store size={31} weight="Outline" aria-hidden />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold">{profile.name}</h2>
              <p className="mt-1 text-sm text-muted">{profile.activity}</p>
            </div>
          </div>
          <button type="button" onClick={onEdit} className="mt-3 w-full rounded-xl bg-ink px-4 py-3 text-sm font-bold text-paper transition hover:bg-ink/85">
            Modificar negocio
          </button>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold tracking-[-0.03em]">Tu identidad visual</h2>
          </div>
          <p className="mt-2 text-sm text-muted">Los elementos que hacen único a tu negocio.</p>

          <BrandCard title="Logotipos" onEdit={onEditVisual}>
            <div className="grid grid-cols-3 gap-2">
              {logoResources.length > 0
                ? logoResources.map((resource) => <BrandAsset key={resource.id} label={resource.isPrimary ? 'Principal' : 'Alternativo'} tone="neutral" url={resource.url} />)
                : <BrandAsset label="Principal" tone="dark" url={profile.visualIdentity.logoUrl} />}
              <BrandAsset label="Agregar" tone="paper" add />
            </div>
          </BrandCard>

          <BrandCard title="Colores" onEdit={onEditVisual}>
            <div className="grid grid-cols-3 gap-2">
              {profile.visualIdentity.colors.map((color) => <ColorAsset key={color.id} label={color.isPrimary ? 'Principal' : 'Alternativo'} value={color.value} fallback="#FFFFFF" />)}
              <ColorAsset label="Agregar" value="" fallback="#FFFFFF" add />
            </div>
          </BrandCard>

          <BrandCard title="Tipografías" onEdit={onEditVisual}>
            <div className="grid grid-cols-3 gap-2">
              <FontAsset label="Títulos" fontId={profile.visualIdentity.typography.titleFontId} fonts={profile.availableFonts} tone="green" />
              <FontAsset label="Subtítulos" fontId={profile.visualIdentity.typography.subtitleFontId} fonts={profile.availableFonts} tone="purple" />
              <FontAsset label="Textos" fontId={profile.visualIdentity.typography.bodyFontId} fonts={profile.availableFonts} tone="neutral" />
            </div>
          </BrandCard>
        </section>

        <section className="mt-6">
          <h2 className="text-xl font-bold tracking-[-0.03em]">Información comercial</h2>
          <div className="mt-2 divide-y divide-border">
            {commercialLinks.map(({ title, description, icon: Icon, section }) => (
              <button key={title} type="button" onClick={() => onEditSection(section)} className="flex w-full items-center gap-3 py-4 text-left transition hover:bg-neutral/50">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neutral">
                  <Icon size={20} weight="Outline" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-base font-semibold">{title}</strong>
                  <span className="mt-1 block text-xs text-muted">{description}</span>
                </span>
                <ArrowRight size={19} weight="Outline" aria-hidden />
              </button>
            ))}
          </div>
        </section>
      </div>

    </main>
  )
}

function BrandCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onEdit()
    }
  }

  return (
    <section
      role="button"
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={handleKeyDown}
      className="mt-4 cursor-pointer rounded-2xl border border-border p-3 transition hover:border-ink/50 focus:outline-none focus:ring-2 focus:ring-acid-green"
      aria-label={`Editar ${title.toLocaleLowerCase()}`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-base font-bold">{title}</h3>
        <span className="rounded-full border border-border bg-paper px-3 py-2 text-xs font-normal">Editar</span>
      </div>
      {children}
    </section>
  )
}

function BrandAsset({ label, tone, url, add = false }: { label: string; tone: 'dark' | 'neutral' | 'paper'; url?: string | null; add?: boolean }) {
  const imageTone = useImageTone(url ?? '')
  const innerBackground = url
    ? imageTone === 'light' ? 'bg-ink' : imageTone === 'dark' ? 'bg-paper' : 'bg-neutral'
    : tone === 'dark' ? 'bg-ink' : 'bg-neutral'

  return (
    <div className="min-w-0">
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-neutral bg-neutral p-2">
        {add ? <Plus size={19} weight="Outline" /> : <span className={`flex h-full w-full items-center justify-center overflow-hidden rounded-lg ${innerBackground}`}>{url ? <img src={url} alt="" className={`h-full w-full rounded-lg object-contain ${imageTone === 'light' ? 'p-3' : 'p-1'}`} /> : <ImagePlus size={29} weight="Outline" className={tone === 'dark' ? 'text-paper' : 'text-muted'} aria-hidden />}</span>}
      </div>
      <p className="mt-1 truncate text-xs text-muted">{label}</p>
    </div>
  )
}

function ColorAsset({ label, value, fallback, add = false }: { label: string; value: string; fallback: string; add?: boolean }) {
  const displayValue = value || fallback
  return (
    <div className="min-w-0">
      <div style={add ? undefined : { backgroundColor: displayValue }} className={`flex aspect-square items-center justify-center rounded-xl border border-border ${add ? 'bg-neutral' : value ? '' : 'opacity-45'}`}>
        {add && <Plus size={19} weight="Outline" aria-hidden />}
      </div>
      <p className="mt-1 text-xs">{label}</p>
      {!add && <p className={`mt-0.5 text-xs ${value ? 'text-muted' : 'text-muted/60'}`}>{displayValue}</p>}
    </div>
  )
}

function FontAsset({ label, fontId, fonts }: { label: string; fontId: string | null; fonts: BusinessProfile['availableFonts']; tone?: 'green' | 'purple' | 'neutral' }) {
  const font = fonts.find((item) => item.id === fontId)
  return (
    <div className="min-w-0">
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-ink p-2 text-center text-paper">
        <span className="text-3xl font-medium tracking-[-0.08em]" style={{ fontFamily: font?.cssFamily ?? 'inherit' }} aria-hidden>Aa</span>
      </div>
      <p className="mt-1 truncate text-xs text-muted">{label}</p>
      <p className="truncate text-xs font-semibold" title={font?.name ?? 'Sin configurar'}>{font?.name ?? 'Sin configurar'}</p>
    </div>
  )
}
