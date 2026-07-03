export type SearchProduct = {
  id: number
  title: string
  quantityStore: number
  price: number
  image: string | null
}

export type SaleItem = {
  uid: string
  productId: number | null
  title: string
  price: number
  quantity: number
  quantityStore: number
  image: string | null
}
