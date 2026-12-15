import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Camera, Plus } from 'reicon-react'
import type { Category } from '@/data/entities/Category'
import type { Item } from '@/data/entities/Item'
import type { ScannedCatalog, ScannedCatalogItem } from '@/data/entities/ScannedCatalog'
import type { CreateItemInput } from '@/data/repositories/ItemRepository'
import { AddInventoryPage } from './AddInventoryPage'
import { InventoryScanPage } from './InventoryScanPage'

export function InventoryAddFlow({ categories, onBack, onSave, onScan, onImport }: {
  categories: Category[]
  onBack: () => void
  onSave: (input: Omit<CreateItemInput, 'negocioId'>) => Promise<Item>
  onScan: (image: File) => Promise<ScannedCatalog>
  onImport: (items: ScannedCatalogItem[]) => Promise<void>
}) {
  const [method, setMethod] = useState<'manual' | 'scan' | null>(null)
  if (method === 'manual') return <AddInventoryPage categories={categories} onBack={() => setMethod(null)} onGoToInventory={onBack} onSave={onSave} />
  if (method === 'scan') return <InventoryScanPage onBack={() => setMethod(null)} onGoToInventory={onBack} onScan={onScan} onImport={onImport} onAddMore={() => setMethod(null)} />

  return <main className="screen-transition-forward min-h-screen bg-paper px-4 pb-12 pt-5 text-ink sm:px-8 sm:pt-8">
    <div className="mx-auto max-w-3xl">
      <button type="button" onClick={onBack} aria-label="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5"><ArrowLeft2 size={18} weight="Outline" aria-hidden /></button>
      <section className="mt-8">
        <p className="text-sm font-semibold text-creative-purple">Nuevo inventario</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¿Cómo deseas agregar?</h1>
        <p className="mt-2 text-sm text-muted">Escanea tu inventario o agrega un producto o servicio de cero.</p>
        <div className="mt-7 grid gap-3">
          {([
            { value: 'scan', title: 'Escanear inventario', description: 'Toma una foto de tu inventario y confirma.', icon: Camera },
            { value: 'manual', title: 'Agregar de cero', description: 'Completa la información de tu producto o servicio.', icon: Plus },
          ] as const).map(({ value, title, description, icon: Icon }) => <button key={value} type="button" onClick={() => setMethod(value)} className="flex items-center gap-4 rounded-2xl border border-border p-4 text-left transition hover:border-ink/50">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-purple-soft"><Icon size={25} weight="Outline" /></span>
            <span className="min-w-0 flex-1"><strong className="block text-base">{title}</strong><span className="mt-1 block text-sm text-muted">{description}</span></span>
            <ArrowRight className="shrink-0" size={20} weight="Outline" />
          </button>)}
        </div>
      </section>
    </div>
  </main>
}
