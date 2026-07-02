import { ProductSale, ProductSaleItem } from "@prisma/client";

export type ProductSalesData = {
  sales: ProductSale[];
  total: number;
  totalPages: number;
  pageSize: number;
};

export type ProductSaleWithItems = ProductSale & {
  items: ProductSaleItem[];
};
