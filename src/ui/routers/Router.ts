export enum RoutePath {
  AdminEditor = '/admin/editor',
  Home = '/',
  SignStart = '/auth/sign-start',
  SignIn = '/auth/sign-in',
  SignUp = '/auth/sign-up',
  Designs = '/designs',
  IndividualDesigns = '/designs/individuals',
  Design = '/designs/:id',
  BasicEditor = '/designs/:id/editor',
  DesignInventory = '/designs/:id/inventory',
  DesignExport = '/designs/:id/export',
  DesignExportPreview = '/designs/:id/export/preview',
  DesignExportSuccess = '/designs/:id/export/success',
  Kits = '/designs/kits',
  Kit = '/designs/kits/:id',
  PublicDesign = '/v/:code',
  Inventory = '/manage/inventory',
  Orders = '/manage/orders',
  Order = '/manage/orders/:id',
  InventoryAdd = '/manage/inventory/add',
  InventoryItem = '/manage/inventory/item/:id',
  InventoryItemEdit = '/manage/inventory/item/:id/edit/:section',
  BusinessProfile = '/business/profile',
  BusinessProfileEdit = '/business/profile/edit',
  BusinessProfileVisualEdit = '/business/profile/edit/visual',
  BusinessProfileGeneralEdit = '/business/profile/edit/general',
  BusinessProfileContactEdit = '/business/profile/edit/contact',
  BusinessProfileLocationEdit = '/business/profile/edit/location',
  BusinessProfileResourcesEdit = '/business/profile/edit/resources',
  BusinessProfilePaymentMethods = '/business/profile/payment-methods',
  BusinessProfilePaymentMethod = '/business/profile/payment-method/:id',
  BusinessProfilePaymentMethodEdit = '/business/profile/payment-method/:id/edit',
  BusinessUpdated = '/business/updated',
}

export class Router {
  navigate(path: RoutePath): void {
    window.history.pushState({}, '', path)
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  currentPath(): RoutePath {
    if (window.location.pathname.startsWith('/v/')) return RoutePath.PublicDesign
    if (/^\/manage\/orders\/[^/]+\/?$/.test(window.location.pathname)) return RoutePath.Order
    if (window.location.pathname.startsWith('/business/profile/payment-method/') && window.location.pathname.endsWith('/edit')) return RoutePath.BusinessProfilePaymentMethodEdit
    if (window.location.pathname.startsWith('/business/profile/payment-method/')) return RoutePath.BusinessProfilePaymentMethod
    const editor = window.location.pathname.match(/^\/designs\/([^/]+)\/(editor|view)\/?$/)
    if (editor) {
      if (editor[2] === 'view') window.history.replaceState({}, '', `/designs/${editor[1]}/editor${window.location.search}${window.location.hash}`)
      return RoutePath.BasicEditor
    }
    if (window.location.pathname.startsWith('/designs/') && window.location.pathname.endsWith('/inventory')) return RoutePath.DesignInventory
    if (window.location.pathname.startsWith('/designs/') && window.location.pathname.endsWith('/export/success')) return RoutePath.DesignExportSuccess
    if (window.location.pathname.startsWith('/designs/') && window.location.pathname.endsWith('/export/preview')) return RoutePath.DesignExportPreview
    if (window.location.pathname.startsWith('/designs/') && window.location.pathname.endsWith('/export')) return RoutePath.DesignExport
    if (window.location.pathname.startsWith('/designs/kits/')) return RoutePath.Kit
    if (window.location.pathname === '/designs/kits') return RoutePath.Kits
    if (window.location.pathname === '/designs/individuals') return RoutePath.IndividualDesigns
    if (window.location.pathname.startsWith('/designs/')) return RoutePath.Design
    if (window.location.pathname.startsWith('/manage/inventory/item/') && window.location.pathname.includes('/edit/')) return RoutePath.InventoryItemEdit
    if (window.location.pathname.startsWith('/manage/inventory/item/')) return RoutePath.InventoryItem
    return Object.values(RoutePath).includes(window.location.pathname as RoutePath)
      ? window.location.pathname as RoutePath
      : RoutePath.Home
  }
}
