import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/fdb", () => ({ fdb: {} }));
vi.mock("../lib/fdb", () => ({ fdb: {} }));
vi.mock('@/lib/firebase', () => ({ getFbAuth: () => ({ currentUser: { getIdToken: async () => 'test-token' } }) }));
vi.mock("@/lib/pawapay.functions", () => ({
  pawaPayDeposit: vi.fn(async () => ({ internal_reference: '11111111-1111-4111-8111-111111111111', status: 'pending' })),
  pawaPayDepositStatus: vi.fn(async () => ({ status: 'success', message: 'Payment received' })),
  pawaPayPayoutStatus: vi.fn(),
}));

vi.mock("@/lib/hostherb.functions", () => ({
  paymentGateway: vi.fn(async ({ data }: { data: { method: string } }) => ({ ok: true, json: JSON.stringify(data.method === 'POST' ? { internal_reference: '11111111-1111-4111-8111-111111111111', status: 'pending' } : { status: 'success' }) })),
}));

import { primeSetting } from "@/lib/app-settings";
import { PAYMENT_KEEPALIVE_MS, paymentBackend, relworx } from "@/lib/relworx";
import { pawaPayDeposit, pawaPayDepositStatus } from "@/lib/pawapay.functions";
import { paymentGateway } from "@/lib/hostherb.functions";
import { gatewayRoute } from "@/lib/hostherb-routes";

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('Uganda customer checkout', () => {
  it('sends the deposit and its confirmation through the mobile money service without calling pawaPay', async () => {
    const reference = '11111111-1111-4111-8111-111111111111';
    const result = await relworx.deposit({ msisdn: '0701345672', amount: 500, currency: 'UGX', reference: 'checkout-test' });
    expect(paymentGateway).toHaveBeenCalledWith({ data: { method: 'POST', path: '/api/deposit', idToken: 'test-token', body: JSON.stringify({ msisdn: '+256701345672', amount: 500, currency: 'UGX', reference: 'checkout-test', description: 'MOVIEMAX subscription' }) } });
    expect(await relworx.requestStatus(result.internal_reference, 'deposits', 'relworx')).toMatchObject({ status: 'success' });
    expect(paymentGateway).toHaveBeenCalledWith({ data: { method: 'GET', path: '/api/request-status?internal_reference=' + reference, idToken: 'test-token' } });
    expect(pawaPayDeposit).not.toHaveBeenCalled();
    expect(pawaPayDepositStatus).not.toHaveBeenCalled();
  });
});

describe('mobile money service routes', () => {
  it('lets customers pay and check a payment, and keeps payouts and balances for admins', () => {
    expect(gatewayRoute('POST', '/api/deposit')).toEqual({ path: '/v1/mobile-money/request-payment', admin: false });
    expect(gatewayRoute('GET', '/api/request-status?internal_reference=abc')).toEqual({ path: '/v1/mobile-money/request-status?internal_reference=abc', admin: false });
    expect(gatewayRoute('POST', '/api/withdraw').admin).toBe(true);
    expect(gatewayRoute('GET', '/api/wallet/balance').admin).toBe(true);
    expect(gatewayRoute('GET', '/api/transactions').admin).toBe(true);
  });
  it('refuses a request it does not know', () => {
    expect(() => gatewayRoute('POST', '/api/anything-else')).toThrow();
  });
});

describe("payment backend", () => {
  it("uses the mobile money service by default", () => {
    primeSetting("payment", {});
    expect(paymentBackend()).toBe("https://cash.hostherb.com");
  });

  it("ignores any old Railway backend saved in settings", () => {
    primeSetting("payment", { backend_url: "https://moviemax-new.up.railway.app/" });
    expect(paymentBackend()).toBe("https://cash.hostherb.com");
  });

  it("replaces payment.bonto.run even when saved in settings", () => {
    primeSetting("payment", { backend_url: "https://payment.bonto.run/" });
    expect(paymentBackend()).toBe("https://cash.hostherb.com");
  });

  it("pings the backend every 3 seconds", () => {
    expect(PAYMENT_KEEPALIVE_MS).toBe(3000);
  });
});

describe("retired Totalum backend", () => {
  it("is replaced even when saved in settings", () => {
    primeSetting("payment", { backend_url: "https://relworx-payments.totalum-project.com" });
    expect(paymentBackend()).toBe("https://cash.hostherb.com");
  });
});
