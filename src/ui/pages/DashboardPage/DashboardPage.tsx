import { useState } from 'react'
import type { ReactNode } from 'react'
import akariMenu from '@/assets/Menú Akari Sushi Bar.png'
import beautyCatalog from '@/assets/Catálogo de spa con flores y transparencia.png'
import {
  ArrowRight,
  Bell,
  Box,
  Briefcase,
  FileText,
  Home,
  Palette,
  Plus,
  User,
} from 'reicon-react'

import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import { UserMenuSheet } from '@/ui/components/UserMenuSheet'

type DashboardPageProps = { profile: BusinessProfile; onCreate: () => void; onInventory: () => void; onBusiness: () => void; onSignOut: () => Promise<void> }

export function DashboardPage({ profile, onCreate, onInventory, onBusiness, onSignOut }: DashboardPageProps) {
  const [activeTab, setActiveTab] = useState('Inicio')
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)

  return (
    <main className="min-h-screen bg-paper pb-24 text-ink md:pb-8">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-10">
        <header className="flex items-center justify-between">
          <button onClick={onBusiness} className="flex items-center gap-3 text-left" aria-label="Abrir mi negocio">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-ink font-display text-lg font-bold text-paper">
              {profile.visualIdentity.logoUrl ? <img src={profile.visualIdentity.logoUrl} alt={`Logotipo de ${profile.name}`} className="h-full w-full object-contain p-1" /> : profile.name.slice(0, 1).toUpperCase()}
            </span>
            <span>
              <span className="block text-xs text-muted">Mi negocio</span>
              <span className="font-display text-base font-bold">{profile.name}</span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            <button className="hidden rounded-full border border-border p-2.5 transition hover:bg-neutral sm:block" aria-label="Notificaciones">
              <Bell size={19} weight="Outline" aria-hidden />
            </button>
            <button onClick={() => setIsUserMenuOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral text-muted transition hover:bg-neutral/70" aria-label="Abrir menú de usuario">
              <User size={20} weight="Outline" aria-hidden />
            </button>
          </div>
        </header>

        <section className="mt-8">
          <p className="text-sm font-semibold text-creative-purple">Tu presencia física y digital</p>
          <h1 className="mt-1 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Haz crecer tu imagen.</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted sm:text-base">Crea y mantén actualizado tu material comercial.</p>
        </section>

        <section className="mt-6 overflow-hidden rounded-3xl bg-acid-green p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <div
              className="aspect-[3/4] overflow-hidden rounded-2xl bg-ink bg-cover bg-center"
              style={{ backgroundImage: `url("${akariMenu}")` }}
              role="img"
              aria-label="akari-sushi-bar-menu"
            />
            <div
              className="aspect-[3/4] overflow-hidden rounded-2xl bg-paper bg-cover bg-center"
              style={{ backgroundImage: `url("${beautyCatalog}")` }}
              role="img"
              aria-label="beauty-salon-services-catalog"
            />
          </div>
          <div className="mt-5 flex flex-col justify-center">
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Tu próxima creación.</h2>
            <p className="mt-2 text-sm sm:text-base">Crea diseños para tu negocio en minutos.</p>
            <button onClick={onCreate} className="mt-5 w-full max-w-md rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-paper transition hover:bg-ink/80 focus:outline-none focus:ring-2 focus:ring-ink focus:ring-offset-2 focus:ring-offset-acid-green">
              Crear diseño
            </button>
          </div>
        </section>

        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Accesos rápidos</h2>
            <button className="hidden text-[9px] font-bold text-creative-purple underline underline-offset-4 sm:block">Ver todos</button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <QuickLink onClick={onInventory} icon={<Box size={20} weight="Outline" />} title="Productos y servicios" description="Crea, edita o elimina productos y servicios" />
            <QuickLink onClick={onBusiness} icon={<Palette size={20} weight="Outline" />} title="Marca del negocio" description="Configura la identidad de tu negocio" purple />
          </div>
        </section>

        <section className="mt-8">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-lg font-bold">Diseños recientes</h2>
            <button className="text-[9px] font-bold text-creative-purple underline underline-offset-4">Ver todos</button>
          </div>
          <div className="mt-3 divide-y divide-border border-y border-border">
            <RecentDesign title="Menú principal" type="Digital · 2 complementos" status="Habilitado" tone="dark" />
            <RecentDesign title="Etiquetas hamburguesas" type="Impresión · PDF" status="Deshabilitado" tone="warm" />
          </div>
        </section>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-paper/95 px-4 py-2.5 backdrop-blur md:static md:mx-auto md:mt-8 md:max-w-7xl md:border-t-0 md:bg-transparent md:px-10 md:py-0">
        <div className="mx-auto flex max-w-lg items-center justify-between md:max-w-none">
          <BottomNavItem icon={<Home size={18} weight="Outline" />} label="Inicio" active={activeTab === 'Inicio'} onClick={() => setActiveTab('Inicio')} />
          <BottomNavItem icon={<FileText size={18} weight="Outline" />} label="Diseños" active={activeTab === 'Diseños'} onClick={() => setActiveTab('Diseños')} />
          <button onClick={onCreate} className="flex flex-col items-center gap-1 text-ink transition hover:text-muted" aria-label="Crear diseño">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink text-paper shadow-sm">
              <Plus size={21} weight="Outline" />
            </span>
            <span style={{ fontSize: '12px', lineHeight: '14px' }}>Crear</span>
          </button>
          <BottomNavItem icon={<Box size={18} weight="Outline" />} label="Inventario" active={activeTab === 'Productos'} onClick={onInventory} />
          <BottomNavItem icon={<Briefcase size={18} weight="Outline" />} label="Negocio" active={activeTab === 'Negocio'} onClick={onBusiness} />
        </div>
      </nav>
      {isUserMenuOpen && <UserMenuSheet onClose={() => setIsUserMenuOpen(false)} onSignOut={onSignOut} />}
    </main>
  )
}

function QuickLink({ icon, title, description, purple = false, onClick }: { icon: ReactNode; title: string; description: string; purple?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`flex min-h-24 items-center justify-between gap-4 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 ${purple ? 'bg-purple-soft' : 'bg-neutral'}`}>
      <span className="flex min-w-0 flex-1 flex-col items-start">
        <span>{icon}</span>
        <strong className="mt-3 block text-sm font-semibold">{title}</strong>
        <span className="mt-1 block text-xs text-muted">{description}</span>
      </span>
      <ArrowRight className="shrink-0" size={19} weight="Outline" aria-hidden />
    </button>
  )
}

function RecentDesign({ title, type, status, tone }: { title: string; type: string; status?: string; tone: 'dark' | 'warm' }) {
  return (
    <div className="flex items-center gap-3 py-4">
      <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl p-2 ${tone === 'dark' ? 'bg-ink' : 'bg-acid-green'}`}>
        <div className={`h-full w-full rounded-lg border ${tone === 'dark' ? 'border-acid-green/50 bg-ink' : 'border-ink/20 bg-paper'}`}>
          <div className="mx-2 mt-2 h-1.5 rounded-full bg-current opacity-70" />
          <div className="mx-2 mt-2 h-3 rounded bg-current opacity-30" />
          <div className="mx-2 mt-1 h-1.5 w-1/2 rounded-full bg-current opacity-50" />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <p className="mt-1 text-xs text-muted">{type}</p>
        {status && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-ink"><span className={`h-1.5 w-1.5 rounded-full ${status === 'Habilitado' ? 'bg-acid-green' : 'bg-muted'}`} />{status}</p>}
      </div>
      <button className="rounded-lg p-2 text-muted transition hover:bg-neutral hover:text-ink" aria-label={`Abrir ${title}`}><ArrowRight size={19} weight="Outline" /></button>
    </div>
  )
}

function BottomNavItem({ icon, label, active, onClick }: { icon: ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex min-w-14 flex-col items-center gap-1 px-1 py-0.5 font-medium transition ${active ? 'text-ink' : 'text-muted hover:text-ink'}`}>
      <span className={`flex h-8 w-8 items-center justify-center rounded-full ${active ? 'bg-acid-green' : 'bg-transparent'}`}>{icon}</span>
      <span style={{ fontSize: '12px', lineHeight: '14px' }}>{label}</span>
    </button>
  )
}
