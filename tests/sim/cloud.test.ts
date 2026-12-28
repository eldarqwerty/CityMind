import { describe, expect, it } from "vitest";
import { decide } from "@/lib/cloud";

describe("Meeting of the local and the cloud city", () => {
  const known = { user: "u", revision: 3, digest: "a" };
  it("uploads when the cloud is empty or older", () => { expect(decide(null, null, "u", "a")).toBe("upload"); expect(decide({ revision: 3 }, known, "u", "b")).toBe("upload"); });
  it("does nothing when both are equal", () => expect(decide({ revision: 3 }, known, "u", "a")).toBe("same"));
  it("takes a newer cloud city only when nothing changed here", () => { expect(decide({ revision: 4 }, known, "u", "a")).toBe("download"); expect(decide({ revision: 4 }, known, "u", "b")).toBe("choice"); });
  it("asks on a new device or for another account", () => { expect(decide({ revision: 3 }, null, "u", "a")).toBe("choice"); expect(decide({ revision: 3 }, known, "v", "a")).toBe("choice"); });
});
