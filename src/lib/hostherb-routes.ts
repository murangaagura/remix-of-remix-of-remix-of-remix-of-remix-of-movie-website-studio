/** Maps the site's payment calls onto cash.hostherb.com and says which need an admin. */
const ROUTES: Record<string, { to: string; admin: boolean }> = {
  "POST /api/deposit": { to: "/v1/mobile-money/request-payment", admin: false },
  "GET /api/request-status": { to: "/v1/mobile-money/request-status", admin: false },
  "POST /api/validate": { to: "/v1/mobile-money/validate", admin: false },
  "POST /api/withdraw": { to: "/v1/mobile-money/send-payment", admin: true },
  "GET /api/wallet/balance": { to: "/v1/mobile-money/wallet-balance", admin: true },
  "GET /api/transactions": { to: "/v1/transactions", admin: true },
  "GET /api/products": { to: "/v1/products", admin: true },
  "GET /api/products/price-list": { to: "/v1/products/price-list", admin: true },
  "GET /api/products/choice-list": { to: "/v1/products/choice-list", admin: true },
  "POST /api/products/validate": { to: "/v1/products/validate", admin: true },
  "POST /api/products/purchase": { to: "/v1/products/purchase", admin: true },
};

export function gatewayRoute(method: string, path: string) {
  const [name = "", query] = path.split("?");
  const route = ROUTES[`${method} ${name}`];
  if (!route) throw new Error("Unknown payment request.");
  return { path: query ? `${route.to}?${query}` : route.to, admin: route.admin };
}
