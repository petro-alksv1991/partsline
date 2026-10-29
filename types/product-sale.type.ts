import { ProductSale, ProductSaleItem } from "@prisma/client";

export type ProductSaleListItem = ProductSale & {
  totalAmount: number;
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
