import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FeaturesStrip } from "@/components/home/FeaturesStrip";
import { FEATURE_CARDS } from "@/config/features";
import { featureCards, joinOr } from "@/lib/home/features";

const ctx = { freeDeliveryMin: 5000, paymentMethods: ["cod", "jazzcash", "easypaisa"] as const };

describe("features strip content (Phase 4)", () => {
  it("has the four agreed cards, in order", () => {
    expect(featureCards(ctx).map((c) => c.key)).toEqual(["pakistan", "worldwide", "payments", "chat"]);
  });

  it("fills delivery times, free-delivery amount and live payment methods", () => {
    const [pk, ww, pay, chat] = featureCards(ctx);
    expect(pk.text).toContain("8–12 working days");
    expect(pk.text).toContain("Rs 5,000");
    expect(ww.text).toContain("12–18 working days");
    expect(pay.text).toBe("Pay by Cash on Delivery, JazzCash or Easypaisa.");
    expect(chat.action).toEqual({ kind: "chat", label: "Start a chat" });
    for (const c of featureCards(ctx)) expect(c.text).not.toMatch(/\{\{|\}\}/);
  });

  it("only names payment methods that work now, and drops the card when there are none", () => {
    expect(featureCards({ ...ctx, paymentMethods: ["cod"] })[2].text).toBe("Pay by Cash on Delivery.");
    expect(featureCards({ ...ctx, paymentMethods: [] }).map((c) => c.key)).not.toContain("payments");
  });

  it("leaves out unknown variables instead of showing braces", () => {
    const [card] = featureCards(ctx, [{ key: "x", icon: "box", title: "X", text: "Hello {{nope}} world" }]);
    expect(card.text).toBe("Hello world");
  });

  it("joins lists in plain English", () => {
    expect(joinOr([])).toBe("");
    expect(joinOr(["A"])).toBe("A");
    expect(joinOr(["A", "B"])).toBe("A or B");
    expect(joinOr(["A", "B", "C"])).toBe("A, B or C");
  });

  it("uses only generic icons, no company logos or images", () => {
    for (const c of FEATURE_CARDS) expect(["truck", "globe", "wallet", "chat", "cash"]).toContain(c.icon);
    const { container } = render(<FeaturesStrip cards={featureCards(ctx)} />);
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("renders cards with headings, policy links and a chat button", () => {
    render(<FeaturesStrip cards={featureCards(ctx)} />);
    const section = screen.getByRole("region", { name: "Why shop with us" });
    const cards = within(section).getAllByTestId("feature-card");
    expect(cards).toHaveLength(4);
    expect(cards[0]).toHaveClass("reveal-on-scroll");
    expect(within(section).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Delivery across Pakistan",
      "Worldwide shipping",
      "Pay your way",
      "Live chat",
    ]);
    expect(within(section).getByRole("link", { name: "Shipping details" })).toHaveAttribute("href", "/shipping-policy");
    expect(within(section).getByRole("link", { name: "International shipping" })).toHaveAttribute(
      "href",
      "/shipping-policy#worldwide-shipping",
    );
    expect(within(section).getByRole("button", { name: "Start a chat" })).toBeInTheDocument();
  });

  it("renders nothing without cards", () => {
    const { container } = render(<FeaturesStrip cards={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
