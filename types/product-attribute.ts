export type ProductAttributeSelection = {
  attributeId: number;
  visible: boolean;
  termIds: number[];
};

export type ProductAttributeTermOption = {
  id: number;
  name: string;
  slug: string;
};

export type ProductAttributeOption = {
  id: number;
  name: string;
  slug: string;
  terms: ProductAttributeTermOption[];
};
