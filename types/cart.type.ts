export type CartItemRow = {
  id: string | number;
  title: string;
  slug?: string;
  description?: string | null;
  price: number;
  image?: string | null;
  qty: number;
  productQuantity: number;
};

export type Customer = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  country: string;
  city: string;
  street: string;
  house: string;
  zip: string;
};

export type CreatedOrder = { id: number | string } | null;
