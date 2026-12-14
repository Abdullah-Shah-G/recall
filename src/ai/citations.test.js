import { describe, expect, it } from "vitest";
import { sourceFor, splitCitations } from "./citations";

const sources = [
  { noteId: "seed-deploy", title: "Deployment setup" },
  { noteId: "seed-interview", title: "Interview notes" },
];

describe("splitCitations", () => {
  it("returns plain text untouched", () => {
    expect(splitCitations("no citations here")).toEqual([
      { type: "text", text: "no citations here" },
    ]);
  });

  it("separates citations from the text around them", () => {
    expect(splitCitations("The API runs on Railway [1].")).toEqual([
      { type: "text", text: "The API runs on Railway " },
      { type: "citation", number: 1, raw: "[1]" },
      { type: "text", text: "." },
    ]);
  });

  it("handles several citations, repeats and multi-digit numbers", () => {
    const parts = splitCitations("A [1] B [2] C [1] D [10]");

    expect(parts.filter((part) => part.type === "citation").map((part) => part.number))
      .toEqual([1, 2, 1, 10]);
  });

  it("treats empty and undefined answers as empty", () => {
    expect(splitCitations("")).toEqual([]);
    expect(splitCitations(undefined)).toEqual([]);
  });

  it("leaves non-numeric brackets alone", () => {
    const parts = splitCitations("an [aside] and [a] note");

    expect(parts.every((part) => part.type === "text")).toBe(true);
    expect(parts.map((part) => part.text).join("")).toBe("an [aside] and [a] note");
  });
});

describe("sourceFor", () => {
  it("maps a citation number to the source list", () => {
    const citation = { type: "citation", number: 2, raw: "[2]" };

    expect(sourceFor(citation, sources)).toEqual(sources[1]);
  });

  it("returns null for a number with no source", () => {
    expect(sourceFor({ type: "citation", number: 9 }, sources)).toBeNull();
  });

  it("returns null for text and when there are no sources", () => {
    expect(sourceFor({ type: "text", text: "hi" }, sources)).toBeNull();
    expect(sourceFor({ type: "citation", number: 1 }, [])).toBeNull();
  });
});
