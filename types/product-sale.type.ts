import { ProductSale } from "@prisma/client";

export type ProductSalesData = {
  sales: ProductSale[];
  total: number;
  totalPages: number;
  pageSize: number;
};
