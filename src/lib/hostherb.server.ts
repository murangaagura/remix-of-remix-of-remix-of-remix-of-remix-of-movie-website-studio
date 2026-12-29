import { paymentKey } from "./payment-keys.server";
import { gatewayRoute } from "./hostherb-routes";

const BASE = "https://cash.hostherb.com";

export async function callGateway(input: { method: "GET" | "POST"; path: string; idToken: string; body?: string | undefined }) {
  const route = gatewayRoute(input.method, input.path);
  // Payouts, balances and history move or reveal the business's money.
  if (route.admin) {
    const { requireAdmin } = await import("./admin-guard.server");
    await requireAdmin(input.idToken);
  }
  const key = paymentKey("HOSTHERB_APP_KEY");
  if (!key) throw new Error("Mobile money is not set up.");
  const res = await fetch(`${BASE}${route.path}`, {
    method: input.method,
    headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${key}` },
    ...(input.body ? { body: input.body } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string; success?: boolean; provider_response?: { message?: string } };
  // The service answers some failures with a 200 and only an error field.
  if (!res.ok || json.success === false || json.error)
    throw new Error(json.provider_response?.message ?? json.message ?? json.error ?? `Payment server error ${res.status}`);
  return json;
}
