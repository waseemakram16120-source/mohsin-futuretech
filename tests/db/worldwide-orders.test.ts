import { describe, expect, it } from "vitest";
import { withTx, type Db } from "./helpers";

const UK_PHONE = "+44 7911 123456";
const RECEIPT = (orderId: string) => `${orderId}/receipt-1-abc.png`;

async function submit(db: Db, orderNumber: string, phone: string, txn: string, path: string) {
  await db.as("service_role");
  return db.one<{ r: { payment_status: string } }>("select public.submit_payment_evidence($1, null, $2, $3, $4, null) as r", [
    orderNumber,
    phone,
    txn,
    path,
  ]);
}

async function orderRow(db: Db, id: string) {
  await db.asOwner();
  return db.one<{ delivery_charge: string; total_amount: string; shipping_pending: boolean; payment_link: string | null; delivery_phone: string; status: string }>(
    "select delivery_charge, total_amount, shipping_pending, payment_link, delivery_phone, status from public.orders where id = $1",
    [id],
  );
}

describe("worldwide orders (Phase 5)", () => {
  it("places an international order with shipping to be confirmed and an E.164 phone", async () => {
    await withTx(async (db) => {
      const v = await db.variantWithStock(3);
      const order = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });
      expect(order.country).toBe("GB");
      expect(order.shipping_pending).toBe(true);
      expect(Number(order.delivery_charge)).toBe(0);
      expect(order.payment_status).toBe("awaiting_payment");
      const row = await orderRow(db, order.order_id);
      expect(row.delivery_phone).toBe("+447911123456");
      // Stock is reserved like any other order.
      await db.asOwner();
      const s = await db.one<{ stock_quantity: number }>("select stock_quantity from public.product_variants where id = $1", [v.id]);
      expect(s.stock_quantity).toBe(v.stock_quantity - 1);
    });
  });

  it("offers only the payment link abroad and never at home", async () => {
    await withTx(async (db) => {
      const v = await db.variantWithStock(5);
      for (const method of ["cod", "jazzcash", "easypaisa"] as const) {
        await db.as("service_role");
        await db.query("savepoint t");
        const err = await db
          .placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method, country: "AE", phone: "+971 50 123 4567" })
          .then(() => null, (e: Error) => e);
        expect(err?.message).toBe("payment_method_not_offered");
        await db.query("rollback to savepoint t");
      }
      await db.query("savepoint t");
      const home = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link" }).then(
        () => null,
        (e: Error) => e,
      );
      expect(home?.message).toBe("payment_method_not_offered");
      await db.query("rollback to savepoint t");
    });
  });

  it("rejects a bad international phone, postal code or country", async () => {
    await withTx(async (db) => {
      const v = await db.variantWithStock(5);
      const cases: Array<[Record<string, string>, string]> = [
        [{ phone: "12345" }, "invalid_phone"],
        [{ phone: "03001234567" }, "invalid_phone"],
        [{ postalCode: "!!" }, "invalid_customer"],
        [{ country: "G1" }, "invalid_country"],
        [{ country: "GBR" }, "invalid_country"],
      ];
      for (const [over, code] of cases) {
        await db.as("service_role");
        await db.query("savepoint t");
        const err = await db
          .placeOrder({
            items: [{ variant_id: v.id, quantity: 1 }],
            method: "payment_link",
            country: over.country ?? "GB",
            phone: over.phone ?? UK_PHONE,
            postalCode: over.postalCode,
          })
          .then(() => null, (e: Error) => e);
        expect({ over, message: err?.message }).toEqual({ over, message: code });
        await db.query("rollback to savepoint t");
      }
    });
  });

  it("admin sets the fee (total updates) and link; the customer pays and the admin approves", async () => {
    await withTx(async (db) => {
      const admin = await db.createUser({ admin: true });
      const v = await db.variantWithStock(3);
      const order = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });

      // Payment waits for the fee, then for the link.
      await db.as("service_role");
      expect((await db.fails("select public.submit_payment_evidence($1, null, $2, 'REF-12345', $3, null)", [order.order_number, UK_PHONE, RECEIPT(order.order_id)])).message).toBe(
        "shipping_fee_pending",
      );

      await db.as("authenticated", admin);
      await db.query("select public.admin_set_shipping_fee($1, 6500)", [order.order_id]);
      let row = await orderRow(db, order.order_id);
      expect(row.shipping_pending).toBe(false);
      expect(Number(row.delivery_charge)).toBe(6500);
      expect(Number(row.total_amount)).toBe(Number(order.subtotal) - Number(order.discount_amount) + 6500);

      await db.as("service_role");
      expect((await db.fails("select public.submit_payment_evidence($1, null, $2, 'REF-12345', $3, null)", [order.order_number, UK_PHONE, RECEIPT(order.order_id)])).message).toBe(
        "payment_link_missing",
      );

      await db.as("authenticated", admin);
      expect((await db.fails("select public.admin_set_payment_link($1, 'http://pay.example.com/x')", [order.order_id])).message).toBe("invalid_payment_link");
      await db.query("select public.admin_set_payment_link($1, 'https://pay.example.com/i/abc')", [order.order_id]);
      row = await orderRow(db, order.order_id);
      expect(row.payment_link).toBe("https://pay.example.com/i/abc");

      // Wrong phone can't submit; the right one (any formatting) can.
      await db.as("service_role");
      expect((await db.fails("select public.submit_payment_evidence($1, null, '+447911000000', 'REF-12345', $2, null)", [order.order_number, RECEIPT(order.order_id)])).message).toBe(
        "order_not_found",
      );
      const r = await submit(db, order.order_number, "+44 7911 123456", "REF-12345", RECEIPT(order.order_id));
      expect(r.r.payment_status).toBe("pending_verification");

      await db.asOwner();
      const pay = await db.one<{ id: string; amount: string }>("select id, amount from public.payments where order_id = $1 order by seq desc limit 1", [order.order_id]);
      expect(Number(pay.amount)).toBe(Number(row.total_amount));

      // The fee is locked once a payment is submitted.
      await db.as("authenticated", admin);
      expect((await db.fails("select public.admin_set_shipping_fee($1, 100)", [order.order_id])).message).toBe("shipping_fee_locked");
      await db.query("select public.review_payment($1, 'approve', null)", [pay.id]);
      // Approving confirms the order, as for JazzCash/Easypaisa.
      expect((await orderRow(db, order.order_id)).status).toBe("confirmed");
      await db.as("authenticated", admin);
      expect((await db.fails("select public.admin_set_payment_link($1, null)", [order.order_id])).message).toBe("payment_link_locked");
    });
  });

  it("a payment link order can't be confirmed before the payment is approved", async () => {
    await withTx(async (db) => {
      const admin = await db.createUser({ admin: true });
      const v = await db.variantWithStock(3);
      const order = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "US", phone: "+1 415 555 2671" });
      await db.as("authenticated", admin);
      expect((await db.fails("select public.update_order_status($1, 'confirmed', null)", [order.order_id])).message).toBe("payment_not_verified");
    });
  });

  it("fee and link setters are admin-only and refuse Pakistan orders and bad fees", async () => {
    await withTx(async (db) => {
      const admin = await db.createUser({ admin: true });
      const customer = await db.createUser();
      const v = await db.variantWithStock(5);
      const intl = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });
      const pk = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "cod" });

      await db.as("anon");
      expect((await db.fails("select public.admin_set_shipping_fee($1, 10)", [intl.order_id])).code).toBe("42501");
      await db.as("authenticated", customer);
      expect((await db.fails("select public.admin_set_shipping_fee($1, 10)", [intl.order_id])).message).toBe("forbidden");
      expect((await db.fails("select public.admin_set_payment_link($1, 'https://x.example')", [intl.order_id])).message).toBe("forbidden");
      expect((await db.fails("select public.expire_unpaid_international_orders(7)")).message).toBe("forbidden");

      await db.as("authenticated", admin);
      expect((await db.fails("select public.admin_set_shipping_fee($1, 10)", [pk.order_id])).message).toBe("not_international");
      expect((await db.fails("select public.admin_set_payment_link($1, 'https://x.example')", [pk.order_id])).message).toBe("not_international");
      for (const fee of ["-1", "10.555", "2000000"]) {
        expect((await db.fails("select public.admin_set_shipping_fee($1, $2::numeric)", [intl.order_id, fee])).message).toBe("invalid_shipping_fee");
      }
    });
  });

  it("cancels worldwide orders unpaid for 7 days and returns their stock", async () => {
    await withTx(async (db) => {
      const admin = await db.createUser({ admin: true });
      const v = await db.variantWithStock(4);
      const old = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });
      const fresh = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });
      const feeLate = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "payment_link", country: "GB", phone: UK_PHONE });
      const pkOld = await db.placeOrder({ items: [{ variant_id: v.id, quantity: 1 }], method: "jazzcash" });
      await db.asOwner();
      await db.query("update public.orders set created_at = now() - interval '8 days' where id = any($1)", [[old.order_id, feeLate.order_id, pkOld.order_id]]);
      // Fee set only 2 days ago: the customer still has time to pay.
      await db.query("update public.orders set shipping_fee_set_at = now() - interval '2 days', shipping_pending = false where id = $1", [feeLate.order_id]);

      await db.as("authenticated", admin);
      const n = await db.one<{ n: number }>("select public.expire_unpaid_international_orders(7) as n");
      expect(n.n).toBe(1);
      expect((await orderRow(db, old.order_id)).status).toBe("cancelled");
      expect((await orderRow(db, fresh.order_id)).status).toBe("pending");
      expect((await orderRow(db, feeLate.order_id)).status).toBe("pending");
      expect((await orderRow(db, pkOld.order_id)).status).toBe("pending");
      await db.asOwner();
      const s = await db.one<{ stock_quantity: number }>("select stock_quantity from public.product_variants where id = $1", [v.id]);
      // Four placed, one cancelled.
      expect(s.stock_quantity).toBe(v.stock_quantity - 3);
    });
  });
});
