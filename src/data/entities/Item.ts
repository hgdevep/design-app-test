export interface Item {
  id: string
  negocioId: string
  tipo: 'PRODUCTO' | 'SERVICIO'
  categoria: string
  name: string
  price: number
  currency: string
  createdAt: string
}
