function duplicateProductName(products, name, exceptId) {
  const key = name.trim().toLowerCase();
  return products.some(product => product.active && product.id !== exceptId && product.name.trim().toLowerCase() === key);
}

module.exports = { duplicateProductName };
