import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Mobile money through the cash.hostherb.com service; its app key never reaches the browser. */
export const paymentGateway = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        method: z.enum(["GET", "POST"]),
        path: z.string().max(400),
        idToken: z.string().min(20).max(12000),
        body: z.string().max(4000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const { callGateway } = await import("./hostherb.server");
      return { ok: true as const, json: JSON.stringify(await callGateway(data)) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Payment failed" };
    }
  });
