import { describe, expect, it } from "vitest";
import { zStringList } from "./validation";

describe("zStringList", () => {
  it("splits comma-separated text", () => {
    expect(zStringList().parse("cpp, Software ,")).toEqual(["cpp", "Software"]);
  });
  it("understands JSON tag lists from tag inputs", () => {
    expect(zStringList().parse('[{"name":"cpp"},{"value":"Software"}]')).toEqual(["cpp", "Software"]);
    expect(zStringList().parse('["a","b"]')).toEqual(["a", "b"]);
  });
});
