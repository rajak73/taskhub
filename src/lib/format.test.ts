import { describe, expect, it } from "vitest";
import { pricingLabel } from "./format";

describe("pricingLabel", () => {
  const monthly = { amountPaise: 49_900, intervalMonths: 1 };
  it("says everything is free only while payments are off", () => {
    expect(pricingLabel(false, monthly)).toBe("All tasks free");
  });
  it("shows the free first task and the plan that unlocks the rest", () => {
    expect(pricingLabel(true)).toBe("Task 1 free");
    expect(pricingLabel(true, monthly)).toBe("Task 1 free · ₹499/month for all");
    expect(pricingLabel(true, { amountPaise: 129_900, intervalMonths: 3 })).toBe("Task 1 free · ₹1,299/3 months for all");
  });
});
