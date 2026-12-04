export enum RoutePath {
  Home = '/',
  SignStart = '/auth/sign-start',
  SignIn = '/auth/sign-in',
  SignUp = '/auth/sign-up',
  NewProject = '/projects/new',
  Inventory = '/manage/inventory',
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
  BusinessUpdated = '/business/updated',
}

export class Router {
  navigate(path: RoutePath): void {
    window.history.pushState({}, '', path)
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  currentPath(): RoutePath {
    if (window.location.pathname.startsWith('/manage/inventory/item/') && window.location.pathname.includes('/edit/')) return RoutePath.InventoryItemEdit
    if (window.location.pathname.startsWith('/manage/inventory/item/')) return RoutePath.InventoryItem
    return Object.values(RoutePath).includes(window.location.pathname as RoutePath)
      ? window.location.pathname as RoutePath
      : RoutePath.Home
  }
}
