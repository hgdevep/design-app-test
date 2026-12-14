import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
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
import { PaymentMethodsPage } from '@/ui/pages/BusinessProfilePage/PaymentMethodsPage'
import { PaymentMethodDetailPage } from '@/ui/pages/BusinessProfilePage/PaymentMethodDetailPage'
import { PaymentMethodEditPage } from '@/ui/pages/BusinessProfilePage/PaymentMethodEditPage'
import { SupabaseBusinessProfileRepository } from '@/data/repositories/supabase/SupabaseBusinessProfileRepository'
import { SupabasePaymentMethodRepository } from '@/data/repositories/supabase/SupabasePaymentMethodRepository'
import { SupabaseBusinessTypeRepository } from '@/data/repositories/supabase/SupabaseBusinessTypeRepository'
import { SupabaseItemRepository } from '@/data/repositories/supabase/SupabaseItemRepository'
import { GetBusinessProfile } from '@/data/useCases/GetBusinessProfile'
import { GetPaymentBanks } from '@/data/useCases/GetPaymentBanks'
import { GetPaymentMethods } from '@/data/useCases/GetPaymentMethods'
import { CreatePaymentMethod } from '@/data/useCases/CreatePaymentMethod'
import { DeletePaymentMethod } from '@/data/useCases/DeletePaymentMethod'
import { UpdatePaymentMethod } from '@/data/useCases/UpdatePaymentMethod'
import { SaveBusinessProfile } from '@/data/useCases/SaveBusinessProfile'
import { DeleteBusinessVisualResource } from '@/data/useCases/DeleteBusinessVisualResource'
import { CreateItem } from '@/data/useCases/CreateItem'
import { GetItems } from '@/data/useCases/GetItems'
import { GetItem } from '@/data/useCases/GetItem'
import { UpdateItem } from '@/data/useCases/UpdateItem'
import { DeleteItem } from '@/data/useCases/DeleteItem'
import { GetItemCategories } from '@/data/useCases/GetItemCategories'
import { AddItemImages } from '@/data/useCases/AddItemImages'
import { GetDesigns } from '@/data/useCases/GetDesigns'
import { GetDesign } from '@/data/useCases/GetDesign'
import { GetDesignInventory } from '@/data/useCases/GetDesignInventory'
import { GetRecentDesigns } from '@/data/useCases/GetRecentDesigns'
import { GetDesignKits } from '@/data/useCases/GetDesignKits'
import { GetBusinessFontPage } from '@/data/useCases/GetBusinessFontPage'
import type { CreateItemInput, UpdateItemInput } from '@/data/repositories/ItemRepository'
import type { Item } from '@/data/entities/Item'
import type { BusinessProfileDraft } from '@/data/entities/BusinessProfile'
import type { CreatePaymentMethodInput, PaymentMethod } from '@/data/entities/PaymentMethod'
import { useEnsureFocusedInputVisible } from '@/ui/hooks/useEnsureFocusedInputVisible'
import { useFetch } from '@/ui/hooks/useFetch'
import { SupabaseDesignRepository } from '@/data/repositories/supabase/SupabaseDesignRepository'
import { SupabaseDesignKitRepository } from '@/data/repositories/supabase/SupabaseDesignKitRepository'
import { SupabaseFontRepository } from '@/data/repositories/supabase/SupabaseFontRepository'
import { DesignsPage, DesignDetailPage } from '@/ui/pages/DesignsPage/DesignsPage'
import { BasicEditor } from '@/ui/pages/BasicEditor/BasicEditor'
import { SaveDesignDocument } from '@/data/useCases/SaveDesignDocument'
import { buildDesignMiniatures } from '@/helpers/designMiniatures'
import { DesignExportPage } from '@/ui/pages/DesignsPage/DesignExportPage'
import { DesignExportPreviewPage } from '@/ui/pages/DesignsPage/DesignExportPreviewPage'
import { DesignExportSuccessPage } from '@/ui/pages/DesignsPage/DesignExportSuccessPage'
import { loadDesignExportConfiguration, saveDesignExportConfiguration, withTemplateExportConfiguration } from '@/helpers/designExport'
import { DesignsHubPage } from '@/ui/pages/DesignsPage/DesignsHubPage'
import { KitDetailPage, KitsPage } from '@/ui/pages/DesignsPage/KitsPage'
import { DesignsSkeleton } from '@/ui/pages/DesignsPage/DesignsSkeleton'
import { getDesignItems } from '@/helpers/designInventory'
import { DesignInventoryPage } from '@/ui/pages/DesignsPage/DesignInventoryPage'
import { PublicDesignPage } from '@/ui/pages/PublicDesignPage/PublicDesignPage'
import { SupabaseDesignTemplateRepository } from '@/data/repositories/supabase/SupabaseDesignTemplateRepository'
import { ManageDesignTemplates } from '@/data/useCases/ManageDesignTemplates'
import { ManageDesignTemplateKits } from '@/data/useCases/ManageDesignTemplateKits'
import { SupabaseDesignTemplateKitRepository } from '@/data/repositories/supabase/SupabaseDesignTemplateKitRepository'
import { SupabaseDesignQrRepository } from '@/data/repositories/supabase/SupabaseDesignQrRepository'
import { ManageDesignQr } from '@/data/useCases/ManageDesignQr'
import { publicSupabase, supabase } from '@/data/config/supabase/SupabaseConfig'
import { SupabaseOrderRepository } from '@/data/repositories/supabase/SupabaseOrderRepository'
import { ManageOrders } from '@/data/useCases/ManageOrders'
import { SaveDesignOrderRequests } from '@/data/useCases/SaveDesignOrderRequests'
import { OrdersPage } from '@/ui/pages/OrdersPage/OrdersPage'
import { OrderDetailPage } from '@/ui/pages/OrdersPage/OrderDetailPage'
import { ORDER_REFRESH_INTERVAL_MS } from '@/helpers/orders'
import { ApiExchangeRateRepository } from '@/data/repositories/api/ApiExchangeRateRepository'
import { LocalExchangeRateRepository } from '@/data/repositories/local/LocalExchangeRateRepository'
import { GetExchangeRate } from '@/data/useCases/GetExchangeRate'
import { ExchangeRateProvider } from '@/ui/components/ExchangeRateProvider'
import { DevelopmentExchangeRateRepository } from '@/data/repositories/local/DevelopmentExchangeRateRepository'
import { GetDesignCategorySettings } from '@/data/useCases/GetDesignCategorySettings'
import { SupabaseDesignCategorySettingsRepository } from '@/data/repositories/supabase/SupabaseDesignCategorySettingsRepository'

const AdminEditor = lazy(() => import('@/ui/pages/AdminEditor'))
const manageDesignTemplates = new ManageDesignTemplates(new SupabaseDesignTemplateRepository())
const manageDesignTemplateKits = new ManageDesignTemplateKits(new SupabaseDesignTemplateKitRepository(supabase))
const manageDesignQr = new ManageDesignQr(new SupabaseDesignQrRepository(supabase))
const getDesignCategorySettings = new GetDesignCategorySettings(new SupabaseDesignCategorySettingsRepository())
const environment = import.meta.env.VITE_ENVIRONMENT === 'development' ? 'development' : 'production'
const exchangeRateSource = environment === 'development' ? new DevelopmentExchangeRateRepository() : new ApiExchangeRateRepository()
const getExchangeRate = new GetExchangeRate(new LocalExchangeRateRepository(exchangeRateSource, () => window.localStorage, Date.now, environment))

const router = new Router()
const authRepository = new SupabaseAuthRepository()
const signIn = new SignIn(authRepository)
const signUp = new SignUp(authRepository)
const businessProfileRepository = new SupabaseBusinessProfileRepository()
const paymentMethodRepository = new SupabasePaymentMethodRepository()
const businessTypeRepository = new SupabaseBusinessTypeRepository()
const itemRepository = new SupabaseItemRepository()
const getBusinessProfile = new GetBusinessProfile(businessProfileRepository)
const getPaymentBanks = new GetPaymentBanks(paymentMethodRepository)
const getPaymentMethods = new GetPaymentMethods(paymentMethodRepository)
const createPaymentMethod = new CreatePaymentMethod(paymentMethodRepository)
const deletePaymentMethod = new DeletePaymentMethod(paymentMethodRepository)
const updatePaymentMethod = new UpdatePaymentMethod(paymentMethodRepository)
const saveBusinessProfile = new SaveBusinessProfile(businessProfileRepository)
const deleteBusinessVisualResource = new DeleteBusinessVisualResource(businessProfileRepository)
const createItem = new CreateItem(itemRepository)
const getItems = new GetItems(itemRepository)
const getItem = new GetItem(itemRepository)
const updateItem = new UpdateItem(itemRepository)
const deleteItem = new DeleteItem(itemRepository)
const getItemCategories = new GetItemCategories(itemRepository)
const addItemImages = new AddItemImages(itemRepository)
const designRepository = new SupabaseDesignRepository()
const publicDesignRepository = new SupabaseDesignRepository(publicSupabase)
const getPublicDesignInventory = new GetDesignInventory(publicDesignRepository)
const getPublicPaymentMethods = new GetPaymentMethods(new SupabasePaymentMethodRepository(publicSupabase))
const publicOrders = new ManageOrders(new SupabaseOrderRepository(publicSupabase))
const manageOrders = new ManageOrders(new SupabaseOrderRepository())
const saveDesignOrderRequests = new SaveDesignOrderRequests(designRepository)
const publicMetricEvents = new Set<string>()
const getDesigns = new GetDesigns(designRepository)
const getDesign = new GetDesign(designRepository)
const getDesignInventory = new GetDesignInventory(designRepository)
const saveDesignDocument = new SaveDesignDocument(designRepository)
const getRecentDesigns = new GetRecentDesigns(designRepository)
const designKitRepository = new SupabaseDesignKitRepository()
const getDesignKits = new GetDesignKits(designKitRepository)
const fontRepository = new SupabaseFontRepository()
const searchAdminFonts = (search: string) => fontRepository.getCatalog(search)
const getBusinessFontPage = new GetBusinessFontPage(fontRepository)
const authPaths = new Set<RoutePath>([RoutePath.SignStart, RoutePath.SignIn, RoutePath.SignUp])
const businessPaths = new Set<RoutePath>([
  RoutePath.BusinessProfile,
  RoutePath.BusinessProfileEdit,
  RoutePath.BusinessProfileVisualEdit,
  RoutePath.BusinessProfileGeneralEdit,
  RoutePath.BusinessProfileContactEdit,
  RoutePath.BusinessProfileLocationEdit,
  RoutePath.BusinessProfileResourcesEdit,
  RoutePath.BusinessProfilePaymentMethods,
  RoutePath.BusinessProfilePaymentMethod,
  RoutePath.BusinessProfilePaymentMethodEdit,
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
const designPaths = new Set<RoutePath>([RoutePath.Designs, RoutePath.IndividualDesigns, RoutePath.Design, RoutePath.BasicEditor, RoutePath.DesignInventory, RoutePath.DesignExport, RoutePath.DesignExportPreview, RoutePath.DesignExportSuccess, RoutePath.Kits, RoutePath.Kit])

function App() {
  return <ExchangeRateProvider useCase={getExchangeRate}><AppRoutes /></ExchangeRateProvider>
}

function AppRoutes() {
  useEnsureFocusedInputVisible()

  const [path, setPath] = useState(router.currentPath())
  const [screenKey, setScreenKey] = useState(window.location.pathname)
  const [ordersRevision, setOrdersRevision] = useState(0)
  const [session, setSession] = useState<Session | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const isPublicDesignPath = path === RoutePath.PublicDesign
  const isAdminEditorPath = path === RoutePath.AdminEditor

  useEffect(() => {
    const updateScreen = () => {
      setPath(router.currentPath())
      setScreenKey(window.location.pathname)
      if (router.currentPath() === RoutePath.Home) setOrdersRevision((revision) => revision + 1)
    }
    const onPopState = () => {
      const viewTransitionDocument = document as Document & {
        startViewTransition?: (callback: () => void) => unknown
      }
      if (viewTransitionDocument.startViewTransition) viewTransitionDocument.startViewTransition(updateScreen)
      else updateScreen()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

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
    const updateScreen = () => {
      router.navigate(nextPath)
      setPath(router.currentPath())
      setScreenKey(window.location.pathname)
    }
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (callback: () => void) => unknown
    }
    if (viewTransitionDocument.startViewTransition) viewTransitionDocument.startViewTransition(updateScreen)
    else updateScreen()
  }

  const isOrdersPath = path === RoutePath.Orders || path === RoutePath.Order
  const shouldFetchBusiness = Boolean(session && (path === RoutePath.Home || isOrdersPath || businessPaths.has(path) || inventoryPaths.has(path) || designPaths.has(path)))
  const businessProfileFetch = useFetch(() => getBusinessProfile.execute(), {
    enabled: shouldFetchBusiness,
    cacheKey: `${session?.user.id ?? 'anonymous'}:business-profile`,
  })
  const businessTypesFetch = useFetch(() => businessTypeRepository.getAll(), {
    enabled: Boolean(session && businessTypePaths.has(path)),
    cacheKey: `${session?.user.id ?? 'anonymous'}:business-types`,
  })
  const businessProfile = businessProfileFetch.data
  const recentOrdersFetch = useFetch(
    () => manageOrders.getPage(businessProfile?.id ?? '', 0, 3),
    { enabled: Boolean(session && businessProfile && path === RoutePath.Home), cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'none'}:recent-orders:${ordersRevision}`, refreshIntervalMs: ORDER_REFRESH_INTERVAL_MS },
  )
  const currentOrderId = path === RoutePath.Order ? window.location.pathname.split('/')[3] : null
  const orderFetch = useFetch(
    () => manageOrders.getById(businessProfile?.id ?? '', currentOrderId ?? ''),
    { enabled: Boolean(session && businessProfile && path === RoutePath.Order && currentOrderId), cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'none'}:order:${currentOrderId ?? 'none'}` },
  )
  const loadBusinessFonts = useCallback(
    (search: string, page: number, pageSize: number) => getBusinessFontPage.execute(businessProfile?.id ?? '', search, page, pageSize),
    [businessProfile?.id],
  )
  const businessTypes = businessTypesFetch.data ?? []
  const isBusinessLoading = businessProfileFetch.isLoading
  const businessError = businessProfileFetch.error?.message ?? null
  const paymentMethodsFetch = useFetch(
    () => getPaymentMethods.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && (path === RoutePath.BusinessProfilePaymentMethods || path === RoutePath.BusinessProfilePaymentMethod || path === RoutePath.BusinessProfilePaymentMethodEdit)),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:payment-methods`,
    },
  )
  const paymentBanksFetch = useFetch(() => getPaymentBanks.execute(), {
    enabled: Boolean(session && (path === RoutePath.BusinessProfilePaymentMethods || path === RoutePath.BusinessProfilePaymentMethod || path === RoutePath.BusinessProfilePaymentMethodEdit)),
    cacheKey: 'payment-banks',
  })
  const currentItemId = getInventoryItemId()
  const isInventoryPath = inventoryPaths.has(path)
  const isInventoryListPath = path === RoutePath.Inventory
  const isInventoryItemPath = path === RoutePath.InventoryItem || path === RoutePath.InventoryItemEdit
  const isDesignPath = designPaths.has(path)
  const isIndividualDesignsPath = path === RoutePath.IndividualDesigns
  const isDesignDetailPath = path === RoutePath.Design
  const isBasicEditorPath = path === RoutePath.BasicEditor
  const isDesignInventoryPath = path === RoutePath.DesignInventory
  const isDesignExportPath = path === RoutePath.DesignExport
  const isDesignExportPreviewPath = path === RoutePath.DesignExportPreview
  const isDesignExportSuccessPath = path === RoutePath.DesignExportSuccess
  const isDesignDocumentPath = isBasicEditorPath || isDesignExportPath || isDesignExportPreviewPath
  const isKitsPath = path === RoutePath.Kits
  const isKitDetailPath = path === RoutePath.Kit
  const currentDesignId = getDesignId()
  const currentKitId = getKitId()
  const itemsFetch = useFetch(
    () => getItems.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && (isInventoryListPath || isDesignDetailPath || isDesignInventoryPath || isBasicEditorPath)),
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
  const designsFetch = useFetch(
    () => getDesigns.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && (isIndividualDesignsPath || isDesignDetailPath || isDesignInventoryPath || isDesignExportSuccessPath || isKitDetailPath)),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:designs`,
    },
  )
  const viewedDesignFetch = useFetch(
    () => getDesign.execute(businessProfile?.id ?? '', currentDesignId ?? ''),
    {
      enabled: Boolean(session && businessProfile && isDesignDocumentPath && currentDesignId),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:basic-editor:${currentDesignId ?? 'none'}`,
    },
  )
  const viewedDesign = viewedDesignFetch.data?.id === currentDesignId ? viewedDesignFetch.data : null
  const loadDesignSettings = useCallback(() => getDesignCategorySettings.execute(viewedDesign?.categoryId ?? ''), [viewedDesign?.categoryId])
  const loadQrTargetDesign = useCallback((id: string) => getDesign.execute(businessProfile?.id ?? '', id), [businessProfile?.id])
  const loadQrTargets = useCallback((search: string, page: number) => manageDesignQr.getTargets(businessProfile?.id ?? '', currentDesignId ?? '', search, page), [businessProfile?.id, currentDesignId])
  const viewedInventoryFetch = useFetch(
    async () => ({ designId: viewedDesign?.id, items: await getDesignInventory.execute(viewedDesign) }),
    {
      enabled: Boolean(session && isDesignDocumentPath && viewedDesign?.hasInventory),
      cacheKey: `${session?.user.id ?? 'anonymous'}:design-view-inventory:${viewedDesign?.id ?? 'none'}:${viewedDesign?.uniqueProductService}:${viewedDesign?.inventoryType}:${viewedDesign?.uniqueItemType}`,
    },
  )
  const publicDesignCode = getPublicDesignCode()
  const publicDesignFetch = useFetch(
    () => publicDesignRepository.getByPublicCode(publicDesignCode ?? ''),
    { enabled: isPublicDesignPath && Boolean(publicDesignCode), cacheKey: `public-design:${publicDesignCode ?? 'none'}` },
  )
  const publicDesign = publicDesignFetch.data?.publicCode === publicDesignCode ? publicDesignFetch.data : null
  const publicItemsFetch = useFetch(
    async () => ({ designId: publicDesign?.id, items: await getPublicDesignInventory.execute(publicDesign) }),
    {
      enabled: isPublicDesignPath && Boolean(publicDesign?.hasInventory),
      cacheKey: `public-design-inventory:${publicDesign?.id ?? 'none'}:${publicDesign?.uniqueProductService}:${publicDesign?.inventoryType}:${publicDesign?.uniqueItemType}`,
    },
  )
  const publicBrandingFetch = useFetch(
    () => publicDesignRepository.getPublicBranding(publicDesign?.businessId ?? ''),
    { enabled: isPublicDesignPath && Boolean(publicDesign), cacheKey: `public-design-branding:${publicDesign?.businessId ?? 'none'}` },
  )
  const publicPaymentMethodsFetch = useFetch(
    () => getPublicPaymentMethods.execute(publicDesign?.businessId ?? ''),
    { enabled: isPublicDesignPath && Boolean(publicDesign), cacheKey: `public-design-payment-methods:${publicDesign?.businessId ?? 'none'}` },
  )

  useEffect(() => {
    if (!isPublicDesignPath || !publicDesignFetch.data || !publicDesignCode) return
    const shared = new URLSearchParams(window.location.search).get('shared') === 'true'
    const events: Array<'VIEW' | 'SHARE'> = shared ? ['VIEW', 'SHARE'] : ['VIEW']
    for (const event of events) {
      const eventKey = `${publicDesignCode}:${event}:${window.location.search}`
      if (publicMetricEvents.has(eventKey)) continue
      publicMetricEvents.add(eventKey)
      void publicDesignRepository.recordPublicEvent(publicDesignCode, event).catch(() => {
        publicMetricEvents.delete(eventKey)
      })
    }
  }, [isPublicDesignPath, publicDesignCode, publicDesignFetch.data])
  const recentDesignsFetch = useFetch(
    () => getRecentDesigns.execute(businessProfile?.id ?? '', 5),
    {
      enabled: Boolean(session && businessProfile && path === RoutePath.Home),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:recent-designs`,
    },
  )
  const kitsFetch = useFetch(
    () => getDesignKits.execute(businessProfile?.id ?? ''),
    {
      enabled: Boolean(session && businessProfile && (isKitsPath || isKitDetailPath)),
      cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:design-kits`,
    },
   )
    const currentDesign = isDesignDocumentPath ? viewedDesign : designsFetch.data?.find((design) => design.id === currentDesignId)
   const exportBranding = businessProfile ? {
     fonts: businessProfile.availableFonts, typography: businessProfile.visualIdentity.typography,
     colors: [...businessProfile.visualIdentity.colors].sort((a, b) => a.order - b.order).map((color) => color.value),
     businessName: businessProfile.name, logoUrl: businessProfile.visualIdentity.logoUrl,
   } : null
   const exportConfigurationFetch = useFetch(
     () => designRepository.getPublishedTemplateExportConfiguration(currentDesign?.templateId ?? ''),
     {
       enabled: Boolean(session && businessProfile && (isDesignExportPath || isDesignExportPreviewPath) && currentDesign?.templateId),
       cacheKey: `${session?.user.id ?? 'anonymous'}:${businessProfile?.id ?? 'business'}:design-export-configuration:${currentDesign?.id ?? 'none'}:${currentDesign?.templateId ?? 'none'}`,
     },
   )
   // Cards, validation, preview and download must all receive the same source.
   const exportDesign = currentDesign ? withTemplateExportConfiguration(currentDesign, exportConfigurationFetch.data) : null
   const loadedDesignInventory = viewedInventoryFetch.data
    const currentDesignItems = isDesignDocumentPath
       ? loadedDesignInventory && loadedDesignInventory.designId === currentDesign?.id
         ? loadedDesignInventory.items
         : []
     : currentDesign ? getDesignItems(currentDesign, itemsFetch.data ?? []) : []
  const currentDesignSingleItem = currentDesign?.uniqueProductService
    ? (itemsFetch.data ?? []).find((item) => item.id === currentDesign.inventoryProductIds[0]) ?? null
    : null
  const currentKit = kitsFetch.data?.find((kit) => kit.id === currentKitId)
  const currentPaymentMethodId = getPaymentMethodId()
  const currentPaymentMethod = paymentMethodsFetch.data?.find((method) => method.id === currentPaymentMethodId)
  const isPaymentMethodsPath = path === RoutePath.BusinessProfilePaymentMethods
  const isPaymentPath = isPaymentMethodsPath || path === RoutePath.BusinessProfilePaymentMethod || path === RoutePath.BusinessProfilePaymentMethodEdit

  useEffect(() => {
    if (isAuthLoading) return
    const isAuthRoute = authPaths.has(path)
    if (!session && !isAuthRoute && !isPublicDesignPath && !isAdminEditorPath) navigate(RoutePath.SignStart)
    if (session && isAuthRoute) navigate(RoutePath.Home)
  }, [isAuthLoading, path, session, isPublicDesignPath, isAdminEditorPath])

  if (isAdminEditorPath) return <Suspense fallback={<SplashScreen />}><AdminEditor templates={manageDesignTemplates} kits={manageDesignTemplateKits} searchFonts={searchAdminFonts} /></Suspense>

  if (isPublicDesignPath) {
    if (publicDesignFetch.error) return <DataError title="No se pudo cargar el diseño" message={publicDesignFetch.error.message} />
    if (publicDesignFetch.isLoading || publicBrandingFetch.isLoading || publicPaymentMethodsFetch.isLoading) return <DesignsSkeleton />
    if (!publicDesign) return <DataError title="Diseño no disponible" message="El enlace no existe o el diseño no está publicado." />
    if (publicDesign.hasInventory && publicItemsFetch.error) return <DataError title="No se pudieron cargar los productos" message={publicItemsFetch.error.message} />
    if (publicDesign.hasInventory && (publicItemsFetch.isLoading || publicItemsFetch.data?.designId !== publicDesign.id)) return <DesignsSkeleton />
    if (publicBrandingFetch.error) return <DataError title="No se pudo cargar la identidad del diseño" message={publicBrandingFetch.error.message} />
    if (publicPaymentMethodsFetch.error) return <DataError title="No se pudieron cargar los métodos de pago" message={publicPaymentMethodsFetch.error.message} />
    return <PublicDesignPage key={publicDesign.id} design={publicDesign} products={publicDesign.hasInventory && publicItemsFetch.data?.designId === publicDesign.id ? publicItemsFetch.data.items : []} paymentMethods={publicPaymentMethodsFetch.data ?? []} branding={publicBrandingFetch.data ?? { fonts: [], colors: [], businessName: '', logoUrl: null, typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null } }} onPaymentMethods={() => void publicDesignRepository.recordPublicEvent(publicDesignCode ?? '', 'CTA_CLICK').catch(() => undefined)} onCustomerLookup={(identification) => publicOrders.lookupCustomer(publicDesign.publicCode, identification)} onCustomerOrders={(identification) => publicOrders.getCustomerOrders(publicDesign.publicCode, identification)} onRequestOrder={(input) => publicOrders.request(input)} />
  }
  if (isAuthLoading || (!session && !authPaths.has(path)) || (session && authPaths.has(path))) {
    return <SplashScreen />
  }

  const isBusinessDataPath = path === RoutePath.Home || isOrdersPath || businessPaths.has(path) || inventoryPaths.has(path) || designPaths.has(path)
  if (isInventoryPath && isBusinessLoading) return <InventorySkeleton />
  if (isDesignPath && isBusinessLoading) return <DesignsSkeleton />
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
  if (path === RoutePath.Home && recentOrdersFetch.isLoading) return <DashboardSkeleton />
  if (isPaymentPath && paymentBanksFetch.error) return <DataError title="No se pudieron cargar los bancos" message={paymentBanksFetch.error.message} />
  if (path === RoutePath.Order && orderFetch.isLoading) return <DesignsSkeleton />
  if (path === RoutePath.Order && orderFetch.error) return <DataError title="No se pudo cargar el pedido" message={orderFetch.error.message} />
  if (path === RoutePath.Order && !orderFetch.data) return <DataError title="Pedido no disponible" message="Este pedido no existe o no pertenece a tu negocio." />
  if (isPaymentPath && paymentMethodsFetch.error) return <DataError title="No se pudieron cargar los métodos de pago" message={paymentMethodsFetch.error.message} />
  if (isPaymentPath && (paymentBanksFetch.isLoading || paymentMethodsFetch.isLoading)) return <BusinessProfileSkeleton variant="edit" />
  if (isDesignDocumentPath && viewedDesignFetch.error) return <DataError title="No se pudo cargar el diseño" message={viewedDesignFetch.error.message} />
  if (isDesignDocumentPath && viewedDesignFetch.isLoading) return <DesignsSkeleton />
  if (isDesignDocumentPath && !viewedDesign) return <DataError title="No se encontró el diseño" message="Este diseño no está disponible para tu negocio." />
  if (isBasicEditorPath && !viewedDesign?.document) return <DataError title="Documento no disponible" message="Este diseño no tiene un documento JSON editable." />
  if (isDesignDocumentPath && viewedDesign?.hasInventory && viewedInventoryFetch.error) return <DataError title="No se pudo cargar el inventario del diseño" message={viewedInventoryFetch.error.message} />
  if (isDesignDocumentPath && viewedDesign?.hasInventory && (viewedInventoryFetch.isLoading || viewedInventoryFetch.data?.designId !== viewedDesign.id)) return <DesignsSkeleton />
  if ((path === RoutePath.BusinessProfilePaymentMethod || path === RoutePath.BusinessProfilePaymentMethodEdit) && !currentPaymentMethod) return <DataError title="No se encontró el método de pago" message="Este método ya no está disponible." />
  if (isInventoryPath && businessError) return <DataError message={businessError} />
  if (isInventoryPath && !businessProfile) return <InventorySkeleton />
  if (isInventoryPath && categoriesFetch.error) return <DataError message={categoriesFetch.error.message} />
  if (isInventoryListPath && itemsFetch.isLoading) return <InventorySkeleton />
  if (isInventoryPath && categoriesFetch.isLoading) return <InventorySkeleton />
  if (isInventoryItemPath && itemFetch.isLoading) return <InventorySkeleton />
       if ((isIndividualDesignsPath || isDesignDetailPath || isDesignInventoryPath || isDesignExportSuccessPath || isKitDetailPath) && designsFetch.error) return <DataError title="No se pudieron cargar los diseños" message={designsFetch.error.message} />
       if ((isIndividualDesignsPath || isDesignDetailPath || isDesignInventoryPath || isDesignExportSuccessPath || isKitDetailPath) && designsFetch.isLoading) return <DesignsSkeleton />
     if ((isDesignDetailPath || isDesignExportSuccessPath) && designsFetch.data && !currentDesign) return <DataError title="No se encontró el diseño" message="Este diseño no está disponible para tu negocio." />
      if ((isDesignDetailPath || isDesignInventoryPath) && itemsFetch.error) return <DataError title="No se pudieron cargar los productos" message={itemsFetch.error.message} />
      if ((isDesignDetailPath || isDesignInventoryPath) && itemsFetch.isLoading) return <DesignsSkeleton />
  if ((isKitsPath || isKitDetailPath) && kitsFetch.error) return <DataError title="No se pudieron cargar los kits" message={kitsFetch.error.message} />
  if ((isKitsPath || isKitDetailPath) && kitsFetch.isLoading) return <DesignsSkeleton />
  if (isKitDetailPath && kitsFetch.data && !currentKit) return <DataError title="No se encontró el kit" message="Este kit no está disponible para tu negocio." />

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
  const handleCreatePaymentMethod = async (input: Omit<CreatePaymentMethodInput, 'businessId'>): Promise<PaymentMethod> => {
    if (!businessProfile) throw new Error('No se encontró el negocio')
    const created = await createPaymentMethod.execute({ ...input, businessId: businessProfile.id })
    paymentMethodsFetch.setData([...(paymentMethodsFetch.data ?? []), created])
    return created
  }
  const handleDeletePaymentMethod = async (paymentMethodId: string): Promise<void> => {
    if (!businessProfile) throw new Error('No se encontró el negocio')
    await deletePaymentMethod.execute(businessProfile.id, paymentMethodId)
    paymentMethodsFetch.setData((paymentMethodsFetch.data ?? []).filter((method) => method.id !== paymentMethodId))
  }
  const handleUpdatePaymentMethod = async (input: Omit<CreatePaymentMethodInput, 'businessId'>): Promise<PaymentMethod> => {
    if (!businessProfile || !currentPaymentMethodId) throw new Error('No se encontró el método de pago')
    const updated = await updatePaymentMethod.execute(businessProfile.id, currentPaymentMethodId, input)
    paymentMethodsFetch.setData((paymentMethodsFetch.data ?? []).map((method) => method.id === updated.id ? updated : method))
    return updated
  }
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
    <div key={screenKey} className="screen-transition min-h-screen bg-paper">
        {path === RoutePath.Home && businessProfile && <DashboardPage profile={businessProfile} designs={recentDesignsFetch.data ?? []} orders={recentOrdersFetch.data ?? []} ordersLoading={recentOrdersFetch.isLoading} ordersError={recentOrdersFetch.error?.message ?? null} onRetryOrders={recentOrdersFetch.refetch} onOrders={() => navigate(RoutePath.Orders)} onOpenOrder={(id) => navigate(`/manage/orders/${id}` as RoutePath)} onDesigns={() => navigate(RoutePath.Designs)} onOpenDesign={(id) => navigate(`/designs/${id}` as RoutePath)} onInventory={() => navigate(RoutePath.Inventory)} onBusiness={() => navigate(RoutePath.BusinessProfile)} onSignOut={handleSignOut} />}
        {path === RoutePath.Orders && businessProfile && <OrdersPage key={businessProfile.id} businessId={businessProfile.id} loadPage={(page) => manageOrders.getPage(businessProfile.id, page, 20)} onOpen={(id) => navigate(`/manage/orders/${id}` as RoutePath)} onBack={() => navigate(RoutePath.Home)} />}
        {path === RoutePath.Order && orderFetch.data && <OrderDetailPage order={orderFetch.data} onBack={() => navigate(RoutePath.Orders)} />}
       {path === RoutePath.SignStart && <SignStartPage onSignIn={() => navigate(RoutePath.SignIn)} onSignUp={() => navigate(RoutePath.SignUp)} />}
        {path === RoutePath.SignIn && <SignInPage onBack={() => navigate(RoutePath.SignStart)} onCheckEmail={handleCheckEmail} onSubmit={handleSignIn} />}
       {path === RoutePath.SignUp && <SignUpPage onBack={() => navigate(RoutePath.SignStart)} onCheckEmail={handleCheckEmail} onSubmit={handleSignUp} />}
        {path === RoutePath.Designs && <DesignsHubPage onBack={() => navigate(RoutePath.Home)} onOpenIndividuals={() => navigate(RoutePath.IndividualDesigns)} onOpenKits={() => navigate(RoutePath.Kits)} />}
            {path === RoutePath.IndividualDesigns && designsFetch.data && businessProfile && <DesignsPage designs={designsFetch.data} businessName={businessProfile.name} logoUrl={businessProfile.visualIdentity.logoUrl} fonts={businessProfile.availableFonts} typography={businessProfile.visualIdentity.typography} colors={[...businessProfile.visualIdentity.colors].sort((left, right) => left.order - right.order).map((color) => color.value)}
              onBack={() => navigate(RoutePath.Designs)} onOpenDesign={(id) => navigate(`/designs/${id}` as RoutePath)} />}
            {path === RoutePath.Design && currentDesign && businessProfile && <DesignDetailPage design={currentDesign} products={currentDesignItems} singleItem={currentDesignSingleItem} fonts={businessProfile.availableFonts} typography={businessProfile.visualIdentity.typography} colors={[...businessProfile.visualIdentity.colors].sort((left, right) => left.order - right.order).map((color) => color.value)} businessName={businessProfile.name} logoUrl={businessProfile.visualIdentity.logoUrl} onBack={() => {
              const fromKit = new URLSearchParams(window.location.search).get('fromKit')
              navigate(fromKit ? `/designs/kits/${fromKit}` as RoutePath : RoutePath.IndividualDesigns)
            }} onView={() => navigate(`/designs/${currentDesign.id}/editor` as RoutePath)} onExport={() => navigate(`/designs/${currentDesign.id}/export` as RoutePath)} onOpenItem={(id) => navigate(`/manage/inventory/item/${id}` as RoutePath)} onDelete={() => designRepository.delete(currentDesign.id, businessProfile.id)} />}
           {path === RoutePath.DesignInventory && currentDesign && businessProfile && itemsFetch.data && <DesignInventoryPage design={currentDesign} items={itemsFetch.data} onBack={() => navigate(`/designs/${currentDesign.id}` as RoutePath)} onSave={async (items) => {
              await designRepository.saveInventory(currentDesign.id, businessProfile.id, items)
              viewedDesignFetch.refetch()
              viewedInventoryFetch.refetch()
             designsFetch.setData((designsFetch.data ?? []).map((design) => design.id === currentDesign.id
               ? { ...design, hasInventory: items.length > 0, inventoryProductIds: items.map((item) => item.id) }
               : design))
           }} />}
               {isBasicEditorPath && currentDesign?.document && businessProfile && <BasicEditor key={currentDesign.id} design={{ ...currentDesign, document: currentDesign.document }} business={businessProfile} products={currentDesignItems} inventoryItems={itemsFetch.data ?? []} loadFonts={loadBusinessFonts}
                loadSettings={loadDesignSettings} loadQrTargetDesign={loadQrTargetDesign}
               loadQrTargets={loadQrTargets} onSaveQrTarget={async (id) => {
                 await manageDesignQr.saveTarget(businessProfile.id, currentDesign.id, id)
                 const updated = await getDesign.execute(businessProfile.id, currentDesign.id)
                 if (!updated) throw new Error('No se pudo cargar el diseño actualizado.')
                 viewedDesignFetch.setData(updated)
                 designsFetch.refetch(); recentDesignsFetch.refetch()
               }}
              onBack={() => navigate(`/designs/${currentDesign.id}` as RoutePath)}
              onExport={() => navigate(`/designs/${currentDesign.id}/export` as RoutePath)}
              onPreview={() => navigate(`/v/${currentDesign.publicCode}` as RoutePath)}
             onSaveInventory={async (items) => {
               await designRepository.saveInventory(currentDesign.id, businessProfile.id, items)
               viewedDesignFetch.setData({ ...currentDesign, document: currentDesign.document, inventoryProductIds: items.map((item) => item.id), hasInventory: items.length > 0 })
               viewedInventoryFetch.setData({ designId: currentDesign.id, items })
              }}
               onSavePaymentMethodsVisibility={async (visible) => {
                await designRepository.savePaymentMethodsVisibility(currentDesign.id, businessProfile.id, visible)
                viewedDesignFetch.setData({ ...currentDesign, document: currentDesign.document, showPaymentMethods: visible })
                 if (designsFetch.data) designsFetch.setData(designsFetch.data.map((design) => design.id === currentDesign.id ? { ...design, showPaymentMethods: visible } : design))
                 publicDesignFetch.refetch()
               }}
               onSaveOrderRequests={async (enabled) => {
                 await saveDesignOrderRequests.execute(businessProfile.id, currentDesign.id, enabled)
                 viewedDesignFetch.setData({ ...currentDesign, document: currentDesign.document, allowOrderRequests: enabled })
                 if (designsFetch.data) designsFetch.setData(designsFetch.data.map((design) => design.id === currentDesign.id ? { ...design, allowOrderRequests: enabled } : design))
                 publicDesignFetch.refetch()
               }}
              onSave={async (document, fonts) => {
                const updated = { ...currentDesign, document, fonts: fonts ?? currentDesign.fonts }
                const documentMiniatures = buildDesignMiniatures(updated, currentDesignItems)
                await saveDesignDocument.execute(businessProfile.id, currentDesign.id, document, documentMiniatures)
                viewedDesignFetch.setData({ ...updated, documentMiniatures })
                if (designsFetch.data) designsFetch.setData(designsFetch.data.map((design) => design.id === currentDesign.id ? { ...design, document, fonts: updated.fonts, documentMiniatures } : design))
              publicDesignFetch.refetch()
              recentDesignsFetch.refetch()
            }} />}
              {path === RoutePath.DesignExport && currentDesign && exportDesign && businessProfile && exportBranding && <DesignExportPage key={`${currentDesign.id}:${currentDesign.updatedAt}`} design={exportDesign} isLoadingConfiguration={exportConfigurationFetch.isLoading} configurationError={exportConfigurationFetch.error} onRetryConfiguration={exportConfigurationFetch.refetch} products={currentDesignItems} branding={exportBranding} onBack={() => navigate(`/designs/${currentDesign.id}` as RoutePath)} onViewPreview={(configuration) => { saveDesignExportConfiguration(currentDesign.id, configuration); navigate(`/designs/${currentDesign.id}/export/preview` as RoutePath) }} onExportComplete={(configuration) => { saveDesignExportConfiguration(currentDesign.id, configuration); navigate(`/designs/${currentDesign.id}/export/success` as RoutePath) }} />}
              {path === RoutePath.DesignExportPreview && currentDesign && exportDesign && exportBranding && <DesignExportPreviewPage design={exportDesign} isLoadingConfiguration={exportConfigurationFetch.isLoading} configurationError={exportConfigurationFetch.error} onRetryConfiguration={exportConfigurationFetch.refetch} products={currentDesignItems} branding={exportBranding} configuration={loadDesignExportConfiguration(currentDesign.id)} onBack={() => navigate(`/designs/${currentDesign.id}/export?step=2` as RoutePath)} />}
            {path === RoutePath.DesignExportSuccess && currentDesign && <DesignExportSuccessPage designName={currentDesign.name} isImage={loadDesignExportConfiguration(currentDesign.id)?.target !== 'PRINT_PDF'} isPaginatedImage={loadDesignExportConfiguration(currentDesign.id)?.target !== 'PRINT_PDF' && loadDesignExportConfiguration(currentDesign.id)?.composition === 'PAGINATED'} onViewDesign={() => navigate(`/designs/${currentDesign.id}` as RoutePath)} />}
          {path === RoutePath.Kits && kitsFetch.data && businessProfile && <KitsPage kits={kitsFetch.data} onBack={() => navigate(RoutePath.Designs)} onOpenKit={(id) => navigate(`/designs/kits/${id}` as RoutePath)} />}
          {path === RoutePath.Kit && currentKit && businessProfile && <KitDetailPage kit={currentKit} designs={designsFetch.data ?? []} businessName={businessProfile.name} logoUrl={businessProfile.visualIdentity.logoUrl} fonts={businessProfile.availableFonts} typography={businessProfile.visualIdentity.typography} colors={[...businessProfile.visualIdentity.colors].sort((left, right) => left.order - right.order).map((color) => color.value)} onBack={() => navigate(RoutePath.Kits)} onOpenDesign={(id) => navigate(`/designs/${id}?fromKit=${currentKit.id}` as RoutePath)} />}
       {path === RoutePath.Inventory && itemsFetch.error ? <DataError message={itemsFetch.error.message} /> : path === RoutePath.Inventory && itemsFetch.data && <InventoryPage items={itemsFetch.data} onBack={() => navigate(RoutePath.Home)} onAdd={() => navigate(RoutePath.InventoryAdd)} onOpenItem={(id) => navigate(`/manage/inventory/item/${id}` as RoutePath)} />}
       {path === RoutePath.InventoryAdd && categoriesFetch.data && <AddInventoryPage categories={categoriesFetch.data} onBack={() => navigate(RoutePath.Inventory)} onSave={handleCreateItem} />}
       {path === RoutePath.InventoryItem && itemFetch.error ? <DataError message={itemFetch.error.message} /> : path === RoutePath.InventoryItem && itemFetch.data && <InventoryItemPage item={itemFetch.data} onBack={() => navigate(RoutePath.Inventory)} onDelete={handleDeleteItem} onEdit={(section) => navigate(`/manage/inventory/item/${currentItemId}/edit/${section}` as RoutePath)} />}
       {path === RoutePath.InventoryItemEdit && itemFetch.data && categoriesFetch.data && <EditInventoryPage item={itemFetch.data} categories={categoriesFetch.data} section={window.location.pathname.split('/').pop() ?? 'general'} onBack={() => navigate(`/manage/inventory/item/${currentItemId}` as RoutePath)} onSave={handleUpdateItem} onAddImages={handleAddItemImages} />}
        {path === RoutePath.BusinessProfile && businessProfile && <BusinessProfilePage profile={businessProfile} onHome={() => navigate(RoutePath.Home)} onEdit={() => navigate(RoutePath.BusinessProfileEdit)} onEditVisual={() => navigate(RoutePath.BusinessProfileVisualEdit)} onEditSection={(section) => navigate(section === 'general' ? RoutePath.BusinessProfileGeneralEdit : section === 'contact' ? RoutePath.BusinessProfileContactEdit : section === 'location' ? RoutePath.BusinessProfileLocationEdit : section === 'payments' ? RoutePath.BusinessProfilePaymentMethods : RoutePath.BusinessProfileResourcesEdit)} />}
         {path === RoutePath.BusinessProfileEdit && businessProfile && <BusinessProfileEditPage profile={businessProfile} loadFonts={loadBusinessFonts} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onComplete={() => navigate(RoutePath.BusinessUpdated)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
        {path === RoutePath.BusinessUpdated && <BusinessUpdatedPage onViewBusiness={() => navigate(RoutePath.BusinessProfile)} onGoHome={() => navigate(RoutePath.Home)} />}
         {path === RoutePath.BusinessProfileVisualEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} loadFonts={loadBusinessFonts} step={2} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
         {path === RoutePath.BusinessProfileGeneralEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} loadFonts={loadBusinessFonts} step={1} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
         {path === RoutePath.BusinessProfileContactEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} loadFonts={loadBusinessFonts} step={3} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
         {path === RoutePath.BusinessProfileLocationEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} loadFonts={loadBusinessFonts} step={3} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} />}
          {path === RoutePath.BusinessProfileResourcesEdit && businessProfile && <BusinessSectionEditor profile={businessProfile} loadFonts={loadBusinessFonts} step={2} businessTypes={businessTypes} isBusinessTypesLoading={businessTypesFetch.isLoading} onBack={() => navigate(RoutePath.BusinessProfile)} onSave={handleBusinessSave} onDeleteLogo={handleBusinessVisualResourceDelete} />}
         {path === RoutePath.BusinessProfilePaymentMethods && businessProfile && paymentBanksFetch.data && paymentMethodsFetch.data && <PaymentMethodsPage banks={paymentBanksFetch.data} methods={paymentMethodsFetch.data} onBack={() => navigate(RoutePath.BusinessProfile)} onOpenPaymentMethod={(id) => navigate(`/business/profile/payment-method/${id}` as RoutePath)} onCreate={handleCreatePaymentMethod} />}
         {path === RoutePath.BusinessProfilePaymentMethod && currentPaymentMethod && <PaymentMethodDetailPage method={currentPaymentMethod} onBack={() => navigate(RoutePath.BusinessProfilePaymentMethods)} onEdit={() => navigate(`/business/profile/payment-method/${currentPaymentMethod.id}/edit` as RoutePath)} onDelete={() => handleDeletePaymentMethod(currentPaymentMethod.id)} />}
         {path === RoutePath.BusinessProfilePaymentMethodEdit && currentPaymentMethod && paymentBanksFetch.data && <PaymentMethodEditPage method={currentPaymentMethod} banks={paymentBanksFetch.data} onBack={() => navigate(`/business/profile/payment-method/${currentPaymentMethod.id}` as RoutePath)} onSave={handleUpdatePaymentMethod} />}
    </div>
  )
}

function getInventoryItemId(): string | null {
  const match = window.location.pathname.match(/^\/manage\/inventory\/item\/([^/]+)/)
  return match?.[1] ?? null
}

function getDesignId(): string | null {
  const match = window.location.pathname.match(/^\/designs\/([^/]+)/)
  return match?.[1] ?? null
}

function getPublicDesignCode(): string | null {
  const match = window.location.pathname.match(/^\/v\/([^/]+)/)
  return match?.[1] ? decodeURIComponent(match[1]) : null
}

function getKitId(): string | null {
  const match = window.location.pathname.match(/^\/designs\/kits\/([^/]+)/)
  return match?.[1] ?? null
}

function getPaymentMethodId(): string | null {
  const match = window.location.pathname.match(/^\/business\/profile\/payment-method\/([^/]+)/)
  return match?.[1] ?? null
}

function DataError({ title = 'No se pudieron cargar los productos y servicios', message }: { title?: string; message: string }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-20 text-ink">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-3 text-muted">{message}</p>
    </main>
  )
}

export default App
