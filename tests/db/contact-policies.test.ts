import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx, type Db } from "./helpers";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");

async function submit(db: Db, opts: { sender?: string; email?: string; body?: string; max?: number; userId?: string | null } = {}) {
  await db.as("service_role");
  const { id } = await db.one<{ id: string }>(
    "select public.contact_submit($1, 'Sara Ahmed', $2, '+971501234567', null, 'Shipping', $3, $4, $5) as id",
    [opts.userId ?? null, opts.email ?? "sara@example.com", opts.body ?? "Do you ship to Dubai?", hash(opts.sender ?? "1.2.3.4"), opts.max ?? 5],
  );
  return id;
}

describe("contact form: access", () => {
  it("only the server can submit; browsers cannot insert or call the function", async () => {
    await withTx(async (db) => {
      const alice = await db.createUser();
      for (const role of ["anon", "authenticated"] as const) {
        await db.as(role, role === "authenticated" ? alice : undefined);
        expect(
          (await db.fails("select public.contact_submit(null, 'A B', 'a@b.pk', null, null, null, 'hello there!', $1)", [hash("x")])).code,
        ).toBe("42501");
        expect((await db.fails("insert into public.contact_messages (name, email, body, sender_hash) values ('A B', 'a@b.pk', 'hello there!', $1)", [hash("x")])).code).toBe("42501");
      }
    });
  });

  it("only admins can read messages and change their status", async () => {
    await withTx(async (db) => {
      const alice = await db.createUser();
      const admin = await db.createUser({ admin: true });
      const id = await submit(db, { userId: alice });

      await db.as("anon");
      expect((await db.fails("select * from public.contact_messages")).code).toBe("42501");
      await db.as("authenticated", alice);
      expect(await db.rows("select id from public.contact_messages")).toHaveLength(0); // not even her own
      expect((await db.fails("select public.admin_set_contact_status($1, 'read')", [id])).message).toBe("forbidden");
      expect((await db.fails("update public.contact_messages set status = 'read'")).code).toBe("42501");

      await db.as("authenticated", admin);
      const row = await db.one<{ status: string; email: string; phone: string }>("select status, email, phone from public.contact_messages where id = $1", [id]);
      expect(row).toEqual({ status: "new", email: "sara@example.com", phone: "+971501234567" });
      await db.query("select public.admin_set_contact_status($1, 'archived')", [id]);
      const after = await db.one<{ status: string; read_at: Date | null }>("select status, read_at from public.contact_messages where id = $1", [id]);
      expect(after.status).toBe("archived");
      expect(after.read_at).not.toBeNull();
      expect((await db.fails("select public.admin_set_contact_status(gen_random_uuid(), 'read')")).message).toBe("contact_not_found");
    });
  });
});

describe("contact form: validation and rate limit", () => {
  it("rejects bad input", async () => {
    await withTx(async (db) => {
      await db.as("service_role");
      expect((await db.fails("select public.contact_submit(null, 'A B', 'a@b.pk', null, null, null, 'short', $1)", [hash("v")])).message).toBe(
        "invalid_contact_message",
      );
      expect((await db.fails("select public.contact_submit(null, 'A B', 'not-an-email', null, null, null, 'hello there!', $1)", [hash("v")])).message).toBe(
        "invalid_contact_message",
      );
      expect((await db.fails("select public.contact_submit(null, 'A B', 'a@b.pk', null, null, null, 'hello there!', 'nothex')")).message).toBe(
        "invalid_sender",
      );
    });
  });

  it("limits messages per sender and per email per hour", async () => {
    await withTx(async (db) => {
      await submit(db, { max: 2 });
      await submit(db, { max: 2, email: "other@example.com" });
      expect((await db.fails("select public.contact_submit(null, 'A B', 'third@b.pk', null, null, null, 'hello there!', $1, 2)", [hash("1.2.3.4")])).message).toBe(
        "rate_limited",
      );
      // Same email from another sender is limited too.
      await submit(db, { max: 2, sender: "5.6.7.8", email: "new@example.com" });
      await submit(db, { max: 2, sender: "9.9.9.9", email: "new@example.com" });
      await db.as("service_role");
      expect(
        (await db.fails("select public.contact_submit(null, 'A B', 'new@example.com', null, null, null, 'hello there!', $1, 2)", [hash("10.0.0.1")])).message,
      ).toBe("rate_limited");
      // Older messages no longer count.
      await db.asOwner();
      await db.query("update public.contact_messages set created_at = now() - interval '2 hours'");
      await submit(db, { max: 2 });
    });
  });
});

describe("store settings: announcement and policies", () => {
  it("everyone can read them; only admins can change them", async () => {
    await withTx(async (db) => {
      const alice = await db.createUser();
      const admin = await db.createUser({ admin: true });
      await db.as("authenticated", alice);
      expect((await db.query("update public.store_settings set policy_return = 'x' returning id")).rowCount).toBe(0);
      await db.as("authenticated", admin);
      await db.query("update public.store_settings set announcement_text = 'Hello', policy_return = '## Returns' where id = 1");
      await db.as("anon");
      const s = await db.one<{ announcement_text: string; policy_return: string; policy_refund: string | null }>(
        "select announcement_text, policy_return, policy_refund from public.store_settings",
      );
      expect(s).toEqual({ announcement_text: "Hello", policy_return: "## Returns", policy_refund: null });
    });
  });

  it("limits the announcement length", async () => {
    await withTx(async (db) => {
      await db.asOwner();
      expect((await db.fails("update public.store_settings set announcement_text = repeat('x', 161)")).code).toBe("23514");
    });
  });
});
