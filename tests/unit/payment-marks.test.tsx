import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "@/components/layout/Footer";
import { mergeSettings } from "@/lib/catalog/mappers";
import { parsePaymentsConfig } from "@/lib/payments/config";
import { cardBrandsToShow, paymentMarks } from "@/lib/payments/marks";

const live = { PAYMENTS_ENV: "production", PAYMENTS_LIVE_ENABLED: "true", PAYMENTS_PUBLIC_BASE_URL: "https://shop.pk" };

describe("card marks are shown only when a card gateway is live", () => {
  it("defaults to no cards", () => {
    expect(parsePaymentsConfig({}).cards).toEqual({ brands: [], live: false });
  });

  it("needs production + live switch + card switch + brands", () => {
    expect(parsePaymentsConfig({ PAYMENTS_CARD_BRANDS: "visa,mastercard", PAYMENTS_CARD_GATEWAY_LIVE: "true" }).cards.live).toBe(false); // sandbox
    expect(parsePaymentsConfig({ ...live, PAYMENTS_CARD_BRANDS: "visa,mastercard" }).cards.live).toBe(false); // card switch off
    expect(parsePaymentsConfig({ ...live, PAYMENTS_CARD_GATEWAY_LIVE: "true" }).cards.live).toBe(false); // no brands
    expect(parsePaymentsConfig({ ...live, PAYMENTS_LIVE_ENABLED: "false", PAYMENTS_CARD_BRANDS: "visa", PAYMENTS_CARD_GATEWAY_LIVE: "true" }).cards.live).toBe(false);
    const on = parsePaymentsConfig({ ...live, PAYMENTS_CARD_BRANDS: " Visa, mastercard,amex ", PAYMENTS_CARD_GATEWAY_LIVE: "true" });
    expect(on.cards).toEqual({ brands: ["visa", "mastercard"], live: true });
    expect(on.errors).toContain('PAYMENTS_CARD_BRANDS: unknown brand "amex" ignored.');
  });

  it("also needs a registered card provider", () => {
    expect(cardBrandsToShow({ brands: ["visa"], live: true }, false)).toEqual([]);
    expect(cardBrandsToShow({ brands: ["visa"], live: false }, true)).toEqual([]);
    expect(cardBrandsToShow({ brands: ["visa", "mastercard"], live: true }, true)).toEqual(["visa", "mastercard"]);
  });
});

describe("footer payment marks", () => {
  it("shows only the methods that work, in a fixed order", () => {
    expect(paymentMarks(["easypaisa", "cod"], []).map((m) => m.id)).toEqual(["cod", "easypaisa"]);
    expect(paymentMarks(["cod", "jazzcash", "easypaisa"], ["mastercard", "visa"]).map((m) => m.id)).toEqual([
      "cod",
      "jazzcash",
      "easypaisa",
      "visa",
      "mastercard",
    ]);
  });

  it("never shows a hand-drawn brand logo: text badge until official artwork is configured", () => {
    for (const m of paymentMarks(["cod", "jazzcash", "easypaisa"], ["visa", "mastercard"])) expect(m.artwork).toBeNull();
    render(<Footer settings={mergeSettings(null)} shopLinks={[]} paymentMarks={paymentMarks(["cod", "jazzcash"], [])} />);
    const list = screen.getByRole("list", { name: "Payment methods" });
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Cash on Delivery", "JazzCash"]);
    expect(within(list).queryByText("Visa")).toBeNull();
  });

  it("uses the official artwork as an image with the brand name as alt text when configured", () => {
    render(
      <Footer
        settings={mergeSettings(null)}
        shopLinks={[]}
        paymentMarks={[{ id: "visa", label: "Visa", artwork: "/payment-marks/visa.svg" }]}
      />,
    );
    expect(screen.getByRole("img", { name: "Visa" })).toHaveAttribute("src", "/payment-marks/visa.svg");
  });
});
