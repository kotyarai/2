export function hasOrdersInPreviousMonth(productId, orders, today = new Date()) {
  const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return orders.some((order) => {
    const date = new Date(`${order.order_date}T00:00:00`);
    return date.getFullYear() === previousMonth.getFullYear()
      && date.getMonth() === previousMonth.getMonth()
      && order.items.some((item) => item.product_id === productId);
  });
}

export function enrichProduct(product, categories, orders, today = new Date()) {
  const totalStock = product.variants.reduce((sum, variant) => sum + Number(variant.quantity), 0);
  const hasPreviousOrders = hasOrdersInPreviousMonth(product.id, orders, today);
  const discountPercent = hasPreviousOrders ? 0 : 25;
  const category = categories.find((item) => item.id === product.category_id);
  return {
    ...product,
    categoryName: category?.name || product.category_name || 'Без категории',
    totalStock,
    stockLabel: totalStock > 5 ? 'много' : 'мало',
    isLowStock: totalStock <= 3,
    discountPercent,
    discountedPrice: Math.round(product.base_price * (1 - discountPercent / 100)),
  };
}

export function getProductPrice(product, orders) {
  return hasOrdersInPreviousMonth(product.id, orders)
    ? product.base_price
    : Math.round(product.base_price * 0.75);
}
