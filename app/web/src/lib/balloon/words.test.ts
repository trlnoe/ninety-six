import { describe, expect, it } from "vitest";
import type { UnitProgress } from "../types";
import { lessonsForNewWords } from "./words";

const units = ["U1", "U2", "U3", "U4", "U5"].map((id) => ({ id, authored: id !== "U4" }));
const at = (unitId: string, day: number, completedSteps: number[] = []): UnitProgress => ({
  unitId, currentStep: 1, completedSteps, updatedAt: `2026-12-0${day}T03:00:00.000Z`,
});
const from = (...opened: UnitProgress[]) => lessonsForNewWords(units, Object.fromEntries(opened.map((u) => [u.unitId, u])));

describe("where New Words come from", () => {
  it("is the first lesson for a learner who has not opened one", () => {
    expect(from()).toEqual(["U1", "U2", "U3", "U5"]);
  });

  it("is the unfinished lesson opened last, then the authored lessons after it", () => {
    expect(from(at("U1", 1), at("U3", 5), at("U2", 3))).toEqual(["U3", "U5"]);
  });

  it("passes over lessons still to be written, even one the learner looked into", () => {
    expect(from(at("U2", 3), at("U4", 5))).toEqual(["U2", "U3", "U5"]);
    expect(from(at("U4", 5))).toEqual(["U1", "U2", "U3", "U5"]);
  });

  it("skips finished lessons when looking for it", () => {
    expect(from(at("U2", 3, [1, 2]), at("U3", 5, [1, 2, 3, 4, 5]))).toEqual(["U2", "U3", "U5"]);
  });

  it("is the lesson after the last one opened when all opened ones are finished", () => {
    expect(from(at("U1", 1, [1, 2, 3, 4, 5]), at("U2", 3, [5, 4, 3, 2, 1]))).toEqual(["U3", "U5"]);
  });
});
