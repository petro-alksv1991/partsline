export function getQuantity(quantity: number): string {
  const compare = 10;  
  return quantity > compare ? `${compare}+` : `${quantity}`;
}
