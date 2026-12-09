import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withTx, type Db } from "./helpers";

/** A customer with an order for a product, moved to `status` by the owner. */
async function buyer(db: Db, status: "pending" | "shipped" | "delivered" | "cancelled" = "delivered", name = "Ayesha Khan") {
  const user = await db.createUser({ name });
  const variant = await db.variantWithStock(2);
  const order = await db.placeOrder({ userId: user, items: [{ variant_id: variant.id, quantity: 1 }] });
  await db.asOwner();
  await db.query("update public.orders set status = $2 where id = $1", [order.order_id, status]);
  return { user, productId: variant.product_id, orderId: order.order_id };
}

async function review(db: Db, user: string, productId: string, rating = 5, body = "Great fit and quality, fast delivery.") {
  await db.as("authenticated", user);
  const { id } = await db.one<{ id: string }>("select public.submit_review($1, $2, 'Lovely', $3) as id", [productId, rating, body]);
  return id;
}

describe("reviews: who can write", () => {
  it("a customer with a delivered order can review; it starts pending with a privacy-safe name", async () => {
    await withTx(async (db) => {
      const b = await buyer(db);
      await db.as("authenticated", b.user);
      expect((await db.one<{ ok: boolean }>("select public.can_review_product($1) as ok", [b.productId])).ok).toBe(true);
      const id = await review(db, b.user, b.productId, 4);
      await db.asOwner();
      const row = await db.one("select rating, status, author_name, order_id from public.product_reviews where id = $1", [id]);
      expect(row).toEqual({ rating: 4, status: "pending", author_name: "Ayesha K.", order_id: b.orderId });
    });
  });

  it("orders that are not delivered, other products, guests and strangers cannot review", async () => {
    await withTx(async (db) => {
      for (const status of ["pending", "shipped", "cancelled"] as const) {
        const b = await buyer(db, status);
        await db.as("authenticated", b.user);
        expect((await db.one<{ ok: boolean }>("select public.can_review_product($1) as ok", [b.productId])).ok).toBe(false);
        expect((await db.fails("select public.submit_review($1, 5, null, 'Great fit and quality!')", [b.productId])).message).toBe("not_eligible");
      }
      const b = await buyer(db);
      const stranger = await db.createUser();
      await db.as("authenticated", stranger);
      expect((await db.fails("select public.submit_review($1, 5, null, 'Great fit and quality!')", [b.productId])).message).toBe("not_eligible");
      await db.as("anon");
      expect((await db.fails("select public.submit_review($1, 5, null, 'Great fit and quality!')", [b.productId])).code).toBe("42501");
      expect((await db.fails("select public.can_review_product($1)", [b.productId])).code).toBe("42501");
    });
  });

  it("validates rating and text; nobody can insert or update directly", async () => {
    await withTx(async (db) => {
      const b = await buyer(db);
      await db.as("authenticated", b.user);
      expect((await db.fails("select public.submit_review($1, 6, null, 'Great fit and quality!')", [b.productId])).message).toBe("invalid_rating");
      expect((await db.fails("select public.submit_review($1, 0, null, 'Great fit and quality!')", [b.productId])).message).toBe("invalid_rating");
      expect((await db.fails("select public.submit_review($1, 5, null, 'short')", [b.productId])).message).toBe("invalid_review");
      expect(
        (await db.fails("insert into public.product_reviews (product_id, user_id, rating, body, author_name, status) values ($1, $2, 5, 'Great fit and quality!', 'X', 'approved')", [b.productId, b.user])).code,
      ).toBe("42501");
      const id = await review(db, b.user, b.productId);
      await db.as("authenticated", b.user);
      expect((await db.fails("update public.product_reviews set status = 'approved' where id = $1", [id])).code).toBe("42501");
    });
  });

  it("editing a review keeps one review and sends it back for approval", async () => {
    await withTx(async (db) => {
      const b = await buyer(db);
      const admin = await db.createUser({ admin: true });
      const id = await review(db, b.user, b.productId, 5);
      await db.as("authenticated", admin);
      await db.query("select public.admin_moderate_review($1, 'approved')", [id]);
      const again = await review(db, b.user, b.productId, 2, "Changed my mind after a wash.");
      expect(again).toBe(id);
      await db.asOwner();
      expect(await db.one("select rating, status, moderated_by from public.product_reviews where id = $1", [id])).toEqual({
        rating: 2,
        status: "pending",
        moderated_by: null,
      });
    });
  });
});

describe("reviews: who can read and moderate", () => {
  it("the public sees approved reviews only; authors see their own; admins see all", async () => {
    await withTx(async (db) => {
      const a = await buyer(db, "delivered", "Ali Raza");
      const admin = await db.createUser({ admin: true });
      const id = await review(db, a.user, a.productId);
      const other = await db.createUser();

      await db.as("anon");
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(0);
      await db.as("authenticated", other);
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(0);
      await db.as("authenticated", a.user);
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(1);

      await db.as("authenticated", other);
      expect((await db.fails("select public.admin_moderate_review($1, 'approved')", [id])).message).toBe("forbidden");
      await db.as("authenticated", admin);
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(1);
      await db.query("select public.admin_moderate_review($1, 'approved')", [id]);

      await db.as("anon");
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(1);
      const summary = await db.one<{ review_count: number; average_rating: string }>("select * from public.product_rating_summary($1)", [a.productId]);
      expect(summary.review_count).toBeGreaterThanOrEqual(1);

      await db.as("authenticated", admin);
      await db.query("select public.admin_moderate_review($1, 'hidden')", [id]);
      await db.as("anon");
      expect(await db.rows("select id from public.product_reviews where id = $1", [id])).toHaveLength(0);
      await db.as("authenticated", admin);
      expect((await db.fails("select public.admin_moderate_review(gen_random_uuid(), 'approved')")).message).toBe("review_not_found");
    });
  });

  it("the rating summary counts approved reviews only", async () => {
    await withTx(async (db) => {
      const admin = await db.createUser({ admin: true });
      const a = await buyer(db, "delivered", "A One");
      const ids = [await review(db, a.user, a.productId, 5)];
      for (const rating of [4, 1]) {
        const u = await db.createUser({ name: `R ${rating}` });
        const order = await db.placeOrder({ userId: u, items: [{ variant_id: (await db.variantWithStock(2)).id, quantity: 1 }] });
        await db.asOwner();
        await db.query("update public.orders set status = 'delivered' where id = $1", [order.order_id]);
        ids.push(await review(db, u, a.productId, rating));
      }
      await db.as("authenticated", admin);
      await db.query("select public.admin_moderate_review($1, 'approved')", [ids[0]]);
      await db.query("select public.admin_moderate_review($1, 'approved')", [ids[1]]);
      // ids[2] (1 star) stays pending.
      await db.as("anon");
      const s = await db.one<{ review_count: number; average_rating: string }>("select * from public.product_rating_summary($1)", [a.productId]);
      expect(s).toEqual({ review_count: 2, average_rating: "4.5" });
    });
  });

  it("no seed or setup script creates reviews (no fake reviews)", () => {
    const files = ["supabase/seed.sql", ...readdirSync("supabase/setup").map((f) => `supabase/setup/${f}`)];
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/insert\s+into\s+(public\.)?product_reviews/i);
  });
});
