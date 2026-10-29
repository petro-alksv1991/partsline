import { ProductSale, ProductSaleItem } from "@prisma/client";

export type ProductSaleListItemProduct = {
  id: number;
  title: string;
  price: number;
  quantity: number;
  image: string | null;
};

export type ProductSaleListItem = ProductSale & {
  totalAmount: number;
  items: ProductSaleListItemProduct[];
};

export type ProductSalesData = {
  sales: ProductSaleListItem[];
  total: number;
  totalPages: number;
  pageSize: number;
};

export type ProductSaleWithItems = ProductSale & {
  items: ProductSaleItem[];
};
