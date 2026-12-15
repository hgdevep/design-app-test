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
  Qr,
  User,
} from 'reicon-react'

import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { Design } from '@/data/entities/Design'
import { UserMenuSheet } from '@/ui/components/UserMenuSheet'
import { DesignListRow } from '@/ui/components/DesignListRow'
import type { Order } from '@/data/entities/Order'
import { OrderCard } from '@/ui/pages/OrdersPage/OrderCard'

type DashboardPageProps = { profile: BusinessProfile; designs: Design[]; orders: Order[]; ordersLoading: boolean; ordersError: string | null; onRetryOrders: () => void; onOrders: () => void; onOpenOrder: (id: string) => void; onDesigns: () => void; onOpenDesign: (id: string) => void; onInventory: () => void; onBusiness: () => void; onScan: () => void; onSignOut: () => Promise<void> }

export function DashboardPage({ profile, designs, orders, ordersLoading, ordersError, onRetryOrders, onOrders, onOpenOrder, onDesigns, onOpenDesign, onInventory, onBusiness, onScan, onSignOut }: DashboardPageProps) {
  const [activeTab, setActiveTab] = useState('Inicio')
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const recentDesigns = designs.slice(0, 4)
  const recentOrders = orders
    .filter((order) => {
      const age = Date.now() - new Date(order.createdAt).getTime()
      return age >= 0 && age <= 2 * 24 * 60 * 60 * 1000
    })
    .sort((first, second) => new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime())
    .slice(0, 3)

  return (
    <main className="min-h-screen bg-paper pb-24 text-ink md:pb-8">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-10">
        <header className="flex items-center justify-between">
          <button onClick={onBusiness} className="flex items-center gap-3 text-left" aria-label="Abrir mi negocio">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-ink font-display text-lg font-bold text-paper">
              {profile.visualIdentity.logoUrl ? <img src={profile.visualIdentity.logoUrl} alt={`Logotipo de ${profile.name}`} className="h-full w-full object-cover" /> : profile.name.slice(0, 1).toUpperCase()}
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

         {recentOrders.length > 0 ? <section className="mt-8">
           <div className="flex items-center justify-between gap-3"><h1 className="font-display text-xl font-bold">Últimos pedidos</h1><button type="button" onClick={onOrders} className="min-h-11 text-sm font-semibold text-creative-purple underline underline-offset-4">Ver todos</button></div>
           <div className="order-list-scroll mt-3 flex gap-3 overflow-x-auto pb-1">{recentOrders.map((order) => <OrderCard key={order.id} order={order} compact onOpen={() => onOpenOrder(order.id)} />)}</div>
        </section> : ordersLoading ? <p role="status" className="mt-8 text-sm text-muted">Cargando últimos pedidos…</p> : ordersError ? <div role="alert" className="mt-8 rounded-2xl border border-border p-4"><p className="text-sm">{ordersError}</p><button type="button" onClick={onRetryOrders} className="mt-2 min-h-11 text-sm font-semibold underline">Reintentar</button></div> : <>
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
             <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Materiales listos para vender.</h2>
             <p className="mt-2 max-w-md text-sm sm:text-base">Explora los diseños preparados para tu negocio y revisa cómo están funcionando.</p>
          </div>
        </section>
        </>}

        <section className="mt-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Accesos rápidos</h2>
            <button className="hidden text-[9px] font-bold text-creative-purple underline underline-offset-4 sm:block">Ver todos</button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {orders.length > 0 && <QuickLink onClick={onOrders} icon={<FileText size={20} weight="Outline" />} title="Pedidos" description="Consulta las solicitudes de tus clientes" />}
            <QuickLink onClick={onInventory} icon={<Box size={20} weight="Outline" />} title="Productos y servicios" description="Crea, edita o elimina productos y servicios" />
            <QuickLink onClick={onBusiness} icon={<Palette size={20} weight="Outline" />} title="Marca del negocio" description="Configura la identidad de tu negocio" purple />
          </div>
        </section>

        {recentDesigns.length > 0 && <section className="mt-8">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-lg font-bold">Diseños recientes</h2>
            <button onClick={onDesigns} className="text-[9px] font-bold text-creative-purple underline underline-offset-4">Ver todos</button>
          </div>
          <div className="mt-3 divide-y divide-border border-y border-border">
             {recentDesigns.map((design) => <DesignListRow key={design.id} design={design} fonts={profile.availableFonts} typography={profile.visualIdentity.typography} colors={[...profile.visualIdentity.colors].sort((left, right) => left.order - right.order).map((color) => color.value)} onOpen={() => onOpenDesign(design.id)} />)}
          </div>
        </section>}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-paper/95 px-4 py-2.5 backdrop-blur md:static md:mx-auto md:mt-8 md:max-w-7xl md:border-t-0 md:bg-transparent md:px-10 md:py-0">
        <div className="mx-auto flex max-w-lg items-center justify-between md:max-w-none">
           <BottomNavItem icon={<Home size={18} weight="Outline" />} label="Inicio" active={activeTab === 'Inicio'} onClick={() => setActiveTab('Inicio')} />
           <BottomNavItem icon={<FileText size={18} weight="Outline" />} label="Diseños" active={activeTab === 'Diseños'} onClick={onDesigns} />
           <BottomNavItem icon={<Qr size={26} weight="Outline" />} label="Escanear" active={false} featured onClick={onScan} />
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

function BottomNavItem({ icon, label, active, featured = false, onClick }: { icon: ReactNode; label: string; active: boolean; featured?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={featured ? label : undefined} className={`flex flex-col items-center gap-1 font-medium transition ${featured ? 'h-12 w-12 justify-center rounded-full bg-ink p-0 text-paper shadow-lg hover:bg-ink/90' : 'min-w-14 px-1 py-0.5'} ${!featured && (active ? 'text-ink' : 'text-muted hover:text-ink')}`}>
      <span className={`flex h-8 w-8 items-center justify-center rounded-full ${featured ? 'bg-transparent' : active ? 'bg-acid-green' : 'bg-transparent'}`}>{icon}</span>
      {!featured && <span style={{ fontSize: '12px', lineHeight: '14px' }}>{label}</span>}
    </button>
  )
}
