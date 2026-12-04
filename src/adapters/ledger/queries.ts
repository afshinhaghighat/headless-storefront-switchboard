/**
 * GraphQL documents sent to Ledger. The fixture backend dispatches on
 * `operationName`, but the documents are real and show which fields the
 * adapter depends on.
 */

const MONEY = "amount currencyCode";

const VARIANT_FIELDS = `
  id sku title
  selectedOptions { name value }
  price { ${MONEY} }
  compareAtPrice { ${MONEY} }
  availableForSale quantityAvailable currentlyNotInStock
  backorderLeadDays: metafield(namespace: "shipping", key: "backorder_lead_days") { value }
`;

const PRODUCT_FIELDS = `
  id handle title description vendor tags
  featuredImage { url altText }
  options { name values }
  priceRange { minVariantPrice { ${MONEY} } maxVariantPrice { ${MONEY} } }
  variants(first: 100) { edges { node { ${VARIANT_FIELDS} } } }
`;

const CART_FIELDS = `
  id totalQuantity
  cost { subtotalAmount { ${MONEY} } }
  lines(first: 100) { edges { node {
    id quantity
    merchandise { ... on ProductVariant { ${VARIANT_FIELDS} product { handle title featuredImage { url altText } } } }
    cost { totalAmount { ${MONEY} } }
  } } }
`;

const USER_ERRORS = "userErrors { code field message }";

export const ledgerQueries = {
  Products: `query Products { products(first: 50) { edges { node { ${PRODUCT_FIELDS} } } } }`,
  ProductByHandle: `query ProductByHandle($handle: String!) { product(handle: $handle) { ${PRODUCT_FIELDS} } }`,
  VariantAvailability: `query VariantAvailability($id: ID!) { node(id: $id) { ... on ProductVariant { id quantityAvailable } } }`,
  CartCreate: `mutation CartCreate { cartCreate { cart { ${CART_FIELDS} } ${USER_ERRORS} } }`,
  Cart: `query Cart($cartId: ID!) { cart(id: $cartId) { ${CART_FIELDS} } }`,
  CartLinesAdd: `mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ${CART_FIELDS} } ${USER_ERRORS} } }`,
  CartLinesUpdate: `mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ${CART_FIELDS} } ${USER_ERRORS} } }`,
  CartLinesRemove: `mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) { cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ${CART_FIELDS} } ${USER_ERRORS} } }`,
} as const;

export type LedgerOperation = keyof typeof ledgerQueries;
