// One Million Dots — серверная функция оплаты через PayPal Checkout.
// Развёртывается в Supabase: Edge Functions → имя `paypal`, проверка JWT выключена
// (посетители сайта не входят в аккаунт; функция сама проверяет заказ по коду).
//
// Секреты (Edge Functions → Secrets), вписывает владелец, не в код:
//   PAYPAL_CLIENT_ID  — Client ID приложения PayPal
//   PAYPAL_SECRET     — Secret приложения PayPal (никому не показывать)
//   PAYPAL_ENV        — "sandbox" для теста, "live" для настоящих денег
//   ALLOWED_ORIGINS   — (необязательно) через запятую, откуда можно звать функцию
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.
//
// Действия (POST JSON):
//   {action:"create",  code:"MD-XXXXX"}                       → {id}      создать платёж PayPal на сумму из базы
//   {action:"capture", code:"MD-XXXXX", paypalOrderId:"..."}  → {status}  списать деньги, проверить и подтвердить заказ

import { createClient } from "jsr:@supabase/supabase-js@2";

const LIVE = Deno.env.get("PAYPAL_ENV") === "live";
const API = LIVE ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const CLIENT_ID = Deno.env.get("PAYPAL_CLIENT_ID") ?? "";
const SECRET = Deno.env.get("PAYPAL_SECRET") ?? "";
const ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://tisn19.github.io,http://localhost:8765")
  .split(",").map((s) => s.trim()).filter(Boolean);

// Legacy service_role key first (works today); new-style secret key as fallback,
// because Supabase retires the legacy keys in 2027.
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return String(keys.default ?? Object.values(keys)[0] ?? "");
  } catch { return ""; }
}
const SERVICE_KEY = serviceKey();
const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", SERVICE_KEY, {
  auth: { persistSession: false },
});

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
    "Vary": "Origin",
  };
}
const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": "application/json" } });

let cachedToken: { value: string; until: number } | null = null;
async function accessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.until) return cachedToken.value;
  const res = await fetch(`${API}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(`${CLIENT_ID}:${SECRET}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) {
    let why = "";
    try { why = (await res.json()).error ?? ""; } catch { /* no body */ }
    throw new Error(`paypal_auth ${res.status} ${why} (${LIVE ? "live" : "sandbox"})`.trim());
  }
  const data = await res.json();
  cachedToken = { value: data.access_token, until: Date.now() + (Number(data.expires_in) - 60) * 1000 };
  return cachedToken.value;
}

// deno-lint-ignore no-explicit-any
async function paypal(path: string, init: { method: string; body?: unknown; requestId?: string }): Promise<{ ok: boolean; status: number; data: any }> {
  const headers: Record<string, string> = {
    "Authorization": "Bearer " + await accessToken(),
    "Content-Type": "application/json",
    "Prefer": "return=representation",
  };
  if (init.requestId) headers["PayPal-Request-Id"] = init.requestId;
  const res = await fetch(API + path, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  const h = corsHeaders(req.headers.get("origin") ?? "");
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, h);
  if (!CLIENT_ID || !SECRET || !SERVICE_KEY) {
    return json({ error: "not_configured", missing: [!CLIENT_ID && "PAYPAL_CLIENT_ID", !SECRET && "PAYPAL_SECRET", !SERVICE_KEY && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean) }, 503, h);
  }

  let body: { action?: string; code?: string; paypalOrderId?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400, h); }

  const code = String(body.code ?? "").trim().toUpperCase();
  if (!/^MD-[0-9A-F]{5}$/.test(code)) return json({ error: "bad_code" }, 400, h);

  const { data: order, error } = await db.from("orders").select("*").eq("code", code).maybeSingle();
  if (error) return json({ error: "db" }, 500, h);
  if (!order) return json({ error: "not_found" }, 404, h);
  const value = Number(order.amount_usd).toFixed(2);

  try {
    if (body.action === "create") {
      if (order.status !== "pending") return json({ error: "not_pending", status: order.status }, 409, h);
      const res = await paypal("/v2/checkout/orders", {
        method: "POST",
        requestId: `create-${code}-${Date.now()}`,
        body: {
          intent: "CAPTURE",
          purchase_units: [{
            reference_id: code,
            custom_id: code,
            description: `One Million Dots: ${order.dots} ${order.dots === 1 ? "dot" : "dots"} on the world map`,
            amount: { currency_code: "USD", value },
          }],
          // Без payment_source: покупатель сам выбирает PayPal или карту в кнопках на сайте
          application_context: {
            brand_name: "One Million Dots",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
          },
        },
      });
      if (!res.ok || !res.data?.id) return json({ error: "paypal_create", detail: res.data?.name ?? res.status }, 502, h);
      await db.from("orders").update({ paypal_order_id: res.data.id }).eq("id", order.id);
      return json({ id: res.data.id }, 200, h);
    }

    if (body.action === "capture") {
      const ppId = String(body.paypalOrderId ?? "");
      if (!ppId || ppId !== order.paypal_order_id) return json({ error: "order_mismatch" }, 400, h);
      if (order.status === "confirmed") return json({ status: "confirmed" }, 200, h);
      if (order.status !== "pending") return json({ error: "not_pending", status: order.status }, 409, h);

      let res = await paypal(`/v2/checkout/orders/${encodeURIComponent(ppId)}/capture`, {
        // Свой Request-Id на каждую попытку: после отказа карты покупатель может заплатить другим способом.
        // Двойное списание PayPal не допустит сам (ORDER_ALREADY_CAPTURED).
        method: "POST", requestId: `capture-${ppId}-${Date.now()}`, body: {},
      });
      // deno-lint-ignore no-explicit-any
      const issues: string[] = (res.data?.details ?? []).map((d: any) => d.issue);
      if (!res.ok && issues.includes("ORDER_ALREADY_CAPTURED")) {
        res = await paypal(`/v2/checkout/orders/${encodeURIComponent(ppId)}`, { method: "GET" });
      }
      if (!res.ok) {
        // INSTRUMENT_DECLINED: сайт предложит выбрать другой способ оплаты
        return json({ error: issues[0] ?? res.data?.name ?? "paypal_capture" }, 402, h);
      }

      const unit = res.data?.purchase_units?.[0];
      const cap = unit?.payments?.captures?.[0];
      const amountOk = cap?.amount?.currency_code === "USD" && cap?.amount?.value === value;
      const refOk = unit?.reference_id === code || cap?.custom_id === code;
      if (!cap || !amountOk || !refOk) return json({ error: "verify_failed" }, 400, h);

      if (cap.status === "COMPLETED") {
        const now = new Date().toISOString();
        await db.from("orders")
          .update({ status: "confirmed", decided_at: now, paid_at: cap.create_time ?? now, paypal_capture_id: cap.id })
          .eq("id", order.id).eq("status", "pending");
        return json({ status: "confirmed" }, 200, h);
      }
      // PENDING и подобное: деньги ещё проверяются PayPal; подтвердить можно будет в админке
      await db.from("orders").update({ paypal_capture_id: cap.id }).eq("id", order.id);
      return json({ status: "pending", paypal: cap.status }, 202, h);
    }

    return json({ error: "bad_action" }, 400, h);
  } catch (e) {
    console.error(e);
    // short reason only (e.g. "paypal_auth 401 invalid_client (live)") — never keys or tokens
    const detail = String((e as Error)?.message ?? e).slice(0, 120);
    return json({ error: "server", detail }, 500, h);
  }
});
