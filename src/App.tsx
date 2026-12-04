import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowLeft } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { RoutePath, Router } from '@/ui/routers/Router'
import { SplashScreen } from '@/ui/components/SplashScreen'
import { SupabaseAuthRepository } from '@/data/repositories/supabase/SupabaseAuthRepository'
import { SignIn } from '@/data/useCases/SignIn'
import { SignUp } from '@/data/useCases/SignUp'
import { DashboardPage } from '@/ui/pages/DashboardPage/DashboardPage'
import { DashboardSkeleton } from '@/ui/pages/DashboardPage/DashboardSkeleton'
import { SignInPage } from '@/ui/pages/SignInPage/SignInPage'
import { SignStartPage } from '@/ui/pages/SignStartPage/SignStartPage'
import { SignUpPage } from '@/ui/pages/SignUpPage/SignUpPage'
import { InventoryPage } from '@/ui/pages/InventoryPage/InventoryPage'
import { AddInventoryPage } from '@/ui/pages/InventoryPage/AddInventoryPage'
import { InventoryItemPage } from '@/ui/pages/InventoryPage/InventoryItemPage'
import { EditInventoryPage } from '@/ui/pages/InventoryPage/EditInventoryPage'
import { InventorySkeleton } from '@/ui/pages/InventoryPage/InventorySkeleton'
import { BusinessProfilePage } from '@/ui/pages/BusinessProfilePage/BusinessProfilePage'
import { BusinessProfileEditPage, BusinessSectionEditor } from '@/ui/pages/BusinessProfilePage/BusinessProfileEditPage'
import { BusinessProfileSkeleton } from '@/ui/pages/BusinessProfilePage/BusinessProfileSkeleton'
import { BusinessUpdatedPage } from '@/ui/pages/BusinessProfilePage/BusinessUpdatedPage'
import { SupabaseBusinessProfileRepository } from '@/data/repositories/supabase/SupabaseBusinessProfileRepository'
import { SupabaseBusinessTypeRepository } from '@/data/repositories/supabase/SupabaseBusinessTypeRepository'
import { SupabaseItemRepository } from '@/data/repositories/supabase/SupabaseItemRepository'
import { GetBusinessProfile } from '@/data/useCases/GetBusinessProfile'
import { SaveBusinessProfile } from '@/data/useCases/SaveBusinessProfile'
import { DeleteBusinessVisualResource } from '@/data/useCases/DeleteBusinessVisualResource'
import { CreateItem } from '@/data/useCases/CreateItem'
import { GetItems } from '@/data/useCases/GetItems'
import { GetItem } from '@/data/useCases/GetItem'
import { UpdateItem } from '@/data/useCases/UpdateItem'
import { DeleteItem } from '@/data/useCases/DeleteItem'
import { GetItemCategories } from '@/data/useCases/GetItemCategories'
import { AddItemImages } from '@/data/useCases/AddItemImages'
import type { CreateItemInput, UpdateItemInput } from '@/data/repositories/ItemRepository'
import type { Item } from '@/data/entities/Item'
import type { BusinessProfileDraft } from '@/data/entities/BusinessProfile'
import { useEnsureFocusedInputVisible } from '@/ui/hooks/useEnsureFocusedInputVisible'
import { useFetch } from '@/ui/hooks/useFetch'

const router = new Router()
const authRepository = new SupabaseAuthRepository()
const signIn = new SignIn(authRepository)
const signUp = new SignUp(authRepository)
const businessProfileRepository = new SupabaseBusinessProfileRepository()
const businessTypeRepository = new SupabaseBusinessTypeRepository()
const itemRepository = new SupabaseItemRepository()
const getBusinessProfile = new GetBusinessProfile(businessProfileRepository)
const saveBusinessProfile = new SaveBusinessProfile(businessProfileRepository)
const deleteBusinessVisualResource = new DeleteBusinessVisualResource(businessProfileRepository)
const createItem = new CreateItem(itemRepository)
const getItems = new GetItems(itemRepository)
const getItem = new GetItem(itemRepository)
const updateItem = new UpdateItem(itemRepository)
const deleteItem = new DeleteItem(itemRepository)
const getItemCategories = new GetItemCategories(itemRepository)
const addItemImages = new AddItemImages(itemRepository)
const authPaths = new Set<RoutePath>([RoutePath.SignStart, RoutePath.SignIn, RoutePath.SignUp])
const businessPaths = new Set<RoutePath>([
  RoutePath.BusinessProfile,
  RoutePath.BusinessProfileEdit,
  RoutePath.BusinessProfileVisualEdit,
  RoutePath.BusinessProfileGeneralEdit,
  RoutePath.BusinessProfileContactEdit,
  RoutePath.BusinessProfileLocationEdit,
  RoutePath.BusinessProfileResourcesEdit,
])
const businessTypePaths = new Set<RoutePath>([
  RoutePath.BusinessProfileEdit,
  RoutePath.BusinessProfileGeneralEdit,
])
const inventoryPaths = new Set<RoutePath>([
  RoutePath.Inventory,
  RoutePath.InventoryAdd,
  RoutePath.InventoryItem,
  RoutePath.InventoryItemEdit,
])

function App() {
  useEnsureFocusedInputVisible()

  const [path, setPath] = useState(router.currentPath())
  const [session, setSession] = useState<Session | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)

  useEffect(() => {
    let isMounted = true
    void authRepository.getSession()
      .then((currentSession) => {
        if (isMounted) setSession(currentSession)
      })
      .catch(() => {
        if (isMounted) setSession(null)
      })
      .finally(() => {
        if (isMounted) setIsAuthLoading(false)
      })

    const unsubscribe = authRepository.onAuthStateChange((nextSession) => {
      if (isMounted) setSession(nextSession)
    })

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [])

  const navigate = (nextPath: RoutePath) => {
    router.navigate(nextPath)
    setPath(router.currentPath())
  }

  const shouldFetchBusiness = Boolean(session && (path === RoutePath.Home || businessPaths.has(path) || inventoryPaths.has(path)))
  const businessProfileFetch = useFetch(() => getBusinessProfile.execute(), {
    enabled: shouldFetchBusiness,
    cacheKey: `${session?.user.id ?? 'anonymous'}:business-profile`,
  })
  const businessTypesFetch = useFetch(() => businessTypeRepository.getAll(), {
    enabled: Boolean(session && businessTypePaths.has(path)),
    cacheKey: `${session?.user.id ?? 'anonymous'}:business-types`,
  })
  const businessProfile = businessProfileFetch.data
  const businessTypes = businessTypesFetch.data ?? []
  const isBusinessLoading = businessProfileFetch.isLoading
  const businessError = businessProfileFetch.error?.message ?? null
  const currentItemId = getInventoryItemId()
  const isInventoryPath = inventoryPaths.has(path)
  const isInventoryListPath = path === RoutePath.Inventory
  const isInventoryItemPath = path === RoutePath.InventoryItem || path === RoutePath.InventoryItemEdit
  const itemsFetch = useFetch(
    () => getItems.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && isInventoryListPath),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:inventory`,
    },
  )
  const categoriesFetch = useFetch(
    () => getItemCategories.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && isInventoryPath),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:inventory-categories`,
    },
  )
  const itemFetch = useFetch(
    () => getItem.execute(businessProfile?.id ?? '', currentItemId ?? ''),
    {
      enabled: Boolean(session && businessProfile && isInventoryItemPath && currentItemId),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:inventory-item:${currentItemId ?? 'none'}`,
    },
  )

  useEffect(() => {
    if (isAuthLoading) return
    const isAuthRoute = authPaths.has(path)
    if (!session && !isAuthRoute) navigate(RoutePath.SignStart)
    if (session && isAuthRoute) navigate(RoutePath.Home)
  }, [isAuthLoading, path, session])

  if (isAuthLoading || (!session && !authPaths.has(path)) || (session && authPaths.has(path))) {
    return <SplashScreen />
  }

  const isBusinessDataPath = path === RoutePath.Home || businessPaths.has(path)
  if (isInventoryPath && isBusinessLoading) return <InventorySkeleton />
  if (isBusinessDataPath && isBusinessLoading && path === RoutePath.Home) return <DashboardSkeleton />
  if (isBusinessDataPath && isBusinessLoading) {
    return <BusinessProfileSkeleton variant={path === RoutePath.BusinessProfile ? 'profile' : 'edit'} />
  }
  if (isBusinessDataPath && businessError) {
    return <main className="mx-auto max-w-3xl px-6 py-20 text-ink"><h1 className="text-2xl font-bold">No se pudo cargar el negocio</h1><p className="mt-3 text-muted">{businessError}</p></main>
  }
  if (isBusinessDataPath && !businessProfile) {
    if (path === RoutePath.Home) return <DashboardSkeleton />
    return <BusinessProfileSkeleton variant={path === RoutePath.BusinessProfile ? 'profile' : 'edit'} />
  }
  if (isInventoryPath && businessError) return <DataError message={businessError} />
  if (isInventoryPath && !businessProfile) return <InventorySkeleton />
  if (isInventoryPath && categoriesFetch.error) return <DataError message={categoriesFetch.error.message} />
  if (isInventoryListPath && itemsFetch.isLoading) return <InventorySkeleton />
  if (isInventoryPath && categoriesFetch.isLoading) return <InventorySkeleton />
  if (isInventoryItemPath && itemFetch.isLoading) return <InventorySkeleton />

  const handleSignIn = async (input: { email: string; password: string }) => {
    await signIn.execute(input)
    navigate(RoutePath.Home)
  }

  const handleSignUp = async (input: { email: string; password: string; name: string }) => {
    const result = await signUp.execute(input)
    if (result.session) navigate(RoutePath.Home)
    return { requiresEmailConfirmation: result.requiresEmailConfirmation }
  }

  const handleCheckEmail = (email: string) => signUp.isEmailRegistered(email)
  const handleSignOut = async () => {
    await authRepository.signOut()
    businessProfileFetch.setData(null)
    setSession(null)
    navigate(RoutePath.SignStart)
  }
  const handleBusinessSave = async (draft: BusinessProfileDraft) => {
    const updatedProfile = await saveBusinessProfile.execute(draft)
    businessProfileFetch.setData(updatedProfile)
    return updatedProfile
  }
  const handleBusinessVisualResourceDelete = (resourceId: string) => deleteBusinessVisualResource.execute(resourceId)
  const handleCreateItem = async (input: Omit<CreateItemInput, 'negocioId'>): Promise<Item> => {
    if (!businessProfile) throw new Error('No se encontró el negocio')
    const created = await createItem.execute({ ...input, negocioId: businessProfile.id })
    itemsFetch.setData([...(itemsFetch.data ?? []), created])
    return created
  }
  const handleUpdateItem = async (input: Omit<UpdateItemInput, 'negocioId' | 'id'>): Promise<Item> => {
    if (!businessProfile || !currentItemId) throw new Error('No se encontró el producto o servicio')
    const updated = await updateItem.execute({ ...input, negocioId: businessProfile.id, id: currentItemId })
    itemFetch.setData(updated)
    itemsFetch.setData((itemsFetch.data ?? []).map((item) => item.id === updated.id ? updated : item))
    return updated
  }
  const handleDeleteItem = async () => {
    if (!businessProfile || !currentItemId) throw new Error('No se encontró el producto o servicio')
    await deleteItem.execute(businessProfile.id, currentItemId)
    itemsFetch.setData((itemsFetch.data ?? []).filter((item) => item.id !== currentItemId))
  }
  const handleAddItemImages = async (files: File[]): Promise<Item> => {
    if (!businessProfile || !currentItemId) throw new Error('No se encontró el producto o servicio')
    const updated = await addItemImages.execute(businessProfile.id, currentItemId, files)
    itemFetch.setData(updated)
    itemsFetch.setData((itemsFetch.data ?? []).map((item) => item.id === updated.id ? updated : item))
    return updated
  }

  return (
    <div className="min-h-screen bg-paper">
        {path === RoutePath.Home && businessProfile && <DashboardPage profile={businessProfile} onCreate={() => navigate(RoutePath.NewProject)} onInventory={() => navigate(RoutePath.Inventory)} onBusiness={() => navigate(RoutePath.BusinessProfile)} onSignOut={handleSignOut} />}
       {path === RoutePath.SignStart && <SignStartPage onSignIn={() => navigate(RoutePath.SignIn)} onSignUp={() => navigate(RoutePath.SignUp)} />}
        {path === RoutePath.SignIn && <SignInPage onBack={() => navigate(RoutePath.SignStart)} onCheckEmail={handleCheckEmail} onSubmit={handleSignIn} />}
       {path === RoutePath.SignUp && <SignUpPage onBack={() => navigate(RoutePath.SignStart)} onCheckEmail={handleCheckEmail} onSubmit={handleSignUp} />}
      {path === RoutePath.NewProject && <NewProjectPlaceholder onBack={() => navigate(RoutePath.Home)} />}
       {path === RoutePath.Inventory && itemsFetch.error ? <DataError message={itemsFetch.error.message} /> : path === RoutePath.Inventory && itemsFetch.data && <InventoryPage items={itemsFetch.data} onBack={() => navigate(RoutePath.Home)} onAdd={() => navigate(RoutePath.InventoryAdd)} onOpenItem={(id) => navigate(`/manage/inventory/item/${id}` as RoutePath)} />}
       {path === RoutePath.InventoryAdd && categoriesFetch.data && <AddInventoryPage categories={categoriesFetch.data} onBack={() => navigate(RoutePath.Inventory)} onSave={handleCreateItem} />}
       {path === RoutePath.InventoryItem && itemFetch.error ? <DataError message={itemFetch.error.message} /> : path === RoutePath.InventoryItem && itemFetch.data && <InventoryItemPage item={itemFetch.data} onBack={() => navigate(RoutePath.Inventory)} onDelete={handleDeleteItem} onEdit={(section) => navigate(`/manage/inventory/item/${currentItemId}/edit/${section}` as RoutePath)} />}
       {path === RoutePath.InventoryItemEdit && itemFetch.data && categoriesFetch.data && <EditInventoryPage item={itemFetch.data} categories={categoriesFetch.data} section={window.location.pathname.split('/').pop() ?? 'general'} onBack={() => navigate(`/manage/inventory/item/${currentItemId}` as RoutePath)} onSave={handleUpdateItem} onAddImages={handleAddItemImages} />}
       {path === RoutePath.BusinessProfile && businessProfile && <BusinessProfilePage profile={businessProfile} onHome={() => navigate(RoutePath.Home)} onEdit={() => navigate(RoutePath.BusinessProfileEdit)} onEditVisual={() => navigate(RoutePath.BusinessProfileVisualEdit)} onEditSection={(section) => navigate(section === 'general' ? RoutePath.BusinessProfileGeneralEdit : section === 'contact' ? RoutePath.BusinessProfileContactEdit : section === 'location' ? RoutePath.BusinessProfileLocationEdit : RoutePath.BusinessProfileResourcesEdit)} />}
        {path === RoutePath.BusinessProfileEdit && businessProfile && <BusinessProfileEditPage profile={businessProfile} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onComplete={() => navigate(RoutePath.BusinessUpdated)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
        {path === RoutePath.BusinessUpdated && <BusinessUpdatedPage onViewBusiness={() => navigate(RoutePath.BusinessProfile)} onGoHome={() => navigate(RoutePath.Home)} />}
        {path === RoutePath.BusinessProfileVisualEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} step={2} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
        {path === RoutePath.BusinessProfileGeneralEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} step={1} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
        {path === RoutePath.BusinessProfileContactEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} step={3} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
        {path === RoutePath.BusinessProfileLocationEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} step={3} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
        {path === RoutePath.BusinessProfileResourcesEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} step={2} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
    </div>
  )
}

function NewProjectPlaceholder({ onBack }: { onBack: () => void }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20">
      <Button variant="ghost" onClick={onBack}><span className="flex items-center gap-2"><ArrowLeft size={16} weight="Outline" aria-hidden />Volver al resumen</span></Button>
      <h1 className="mt-8 text-4xl font-bold tracking-tight text-ink">Comienza un nuevo proyecto</h1>
      <p className="mt-3 text-muted">Este flujo está listo para el siguiente paso de validación.</p>
    </main>
  )
}

function getInventoryItemId(): string | null {
  const match = window.location.pathname.match(/^\/manage\/inventory\/item\/([^/]+)/)
  return match?.[1] ?? null
}

function DataError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20 text-ink">
      <h1 className="text-2xl font-bold">No se pudieron cargar los productos y servicios</h1>
      <p className="mt-3 text-muted">{message}</p>
    </main>
  )
}

export default App
