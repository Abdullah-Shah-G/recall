import { describe, expect, it } from "vitest";
import { buildMessages } from "./prompt";

const sources = [
  { title: "Deployment setup", text: "Client on Vercel, API on Railway." },
  { title: "Interview notes", text: "They care about citations." },
];

describe("buildMessages", () => {
  it("produces a system prompt and a user message", () => {
    const messages = buildMessages("Where is the client?", sources);

    expect(messages.map((message) => message.role)).toEqual(["system", "user"]);
  });

  it("numbers the sources in the order they will be cited", () => {
    const [, user] = buildMessages("Where is the client?", sources);

    expect(user.content).toContain("[1] Deployment setup");
    expect(user.content).toContain("[2] Interview notes");
    expect(user.content.indexOf("[1]")).toBeLessThan(user.content.indexOf("[2]"));
  });

  it("includes the question after the notes", () => {
    const [, user] = buildMessages("Where is the client?", sources);

    expect(user.content).toContain("Question: Where is the client?");
    expect(user.content.indexOf("Question:")).toBeGreaterThan(
      user.content.indexOf("Interview notes"),
    );
  });

  it("asks for bracket citations and honesty about missing facts", () => {
    const [system] = buildMessages("anything", sources);

    expect(system.content).toContain("[1]");
    expect(system.content).toMatch(/never invent/i);
  });

  it("truncates a very long source instead of sending it whole", () => {
    const long = { title: "Long", text: "x".repeat(2000) };
    const [, user] = buildMessages("anything", [long]);

    expect(user.content).toContain("…");
    expect(user.content.length).toBeLessThan(2000);
  });

  it("still builds a message when there are no sources", () => {
    const [, user] = buildMessages("anything", []);

    expect(user.content).toContain("Question: anything");
  });
});
