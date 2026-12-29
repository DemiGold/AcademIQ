import { expect, it } from "vitest";
import type { Course } from "../../lib/types";
import { coursesFor } from "./placement";

const course = (code: string, ...offerings: [number, 1 | 2][]) =>
  ({ code, offerings: offerings.map(([level, semester]) => ({ level, semester })) }) as Course;
const all = [course("MTH101", [100, 1]), course("GST102", [100, 2], [200, 1]), course("PHY201", [200, 2]), course("NEW101")];
const codes = (level: number | null, semester: 1 | 2) => coursesFor(all, level, semester).map((c) => c.code);

it("shows a level only what is offered to it that semester", () => {
  expect(codes(100, 1)).toEqual(["MTH101", "NEW101"]);
  expect(codes(100, 2)).toEqual(["GST102", "NEW101"]);
  expect(codes(200, 1)).toEqual(["GST102", "NEW101"]);
});
it("shows every level to someone without an open level", () => {
  expect(codes(null, 2)).toEqual(["GST102", "PHY201", "NEW101"]);
});
