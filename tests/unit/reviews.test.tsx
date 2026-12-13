import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeReviews } from "@/components/reviews/HomeReviews";
import { Stars } from "@/components/reviews/Stars";
import { reviewInputSchema, toSummary } from "@/lib/reviews/schema";

const pid = "7f0c2a3e-1d2b-4c5d-8e9f-0a1b2c3d4e5f";

describe("review input", () => {
  it("accepts a valid review and trims it", () => {
    expect(reviewInputSchema.parse({ productId: pid, rating: "5", title: "  Nice  ", body: "  Fits perfectly, great quality.  " })).toEqual({
      productId: pid,
      rating: 5,
      title: "Nice",
      body: "Fits perfectly, great quality.",
    });
  });

  it("rejects ratings outside 1–5, short or long text and bad ids", () => {
    for (const rating of [0, 6, 2.5]) expect(reviewInputSchema.safeParse({ productId: pid, rating, body: "Fits perfectly." }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ productId: pid, rating: 4, body: "short" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ productId: pid, rating: 4, body: "x".repeat(1001) }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ productId: "nope", rating: 4, body: "Fits perfectly." }).success).toBe(false);
    expect(reviewInputSchema.strict().safeParse({ productId: pid, rating: 4, body: "Fits perfectly.", status: "approved" }).success).toBe(false);
  });
});

describe("rating summary", () => {
  it("maps the database row", () => {
    expect(toSummary([{ review_count: 3, average_rating: "4.3" }])).toEqual({ count: 3, average: 4.3 });
    expect(toSummary([{ review_count: 0, average_rating: null }])).toEqual({ count: 0, average: null });
    expect(toSummary([])).toEqual({ count: 0, average: null });
  });
});

describe("review components", () => {
  it("stars have a text alternative", () => {
    render(<Stars rating={4} />);
    expect(screen.getByRole("img", { name: "4 out of 5 stars" })).toBeInTheDocument();
  });

  it("home section is hidden when there are no approved reviews", () => {
    const { container } = render(<HomeReviews reviews={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("home section shows reviews with a link to the product", () => {
    render(
      <HomeReviews
        reviews={[{ id: pid, rating: 5, title: null, body: "Lovely jacket.", authorName: "Sara A.", createdAt: "2026-12-01T10:00:00Z", product: { name: "Puffer", slug: "puffer" } }]}
      />,
    );
    expect(screen.getByRole("heading", { name: "Customer reviews" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Puffer" })).toHaveAttribute("href", "/products/puffer#reviews");
  });
});
