const MAX_SOURCE_CHARS = 1200;

export function buildMessages(question, sources) {
  const context = sources
    .map((source, index) => {
      const body =
        source.text.length > MAX_SOURCE_CHARS
          ? `${source.text.slice(0, MAX_SOURCE_CHARS)}…`
          : source.text;
      return `[${index + 1}] ${source.title}\n${body}`;
    })
    .join("\n\n");

  return [
    {
      role: "system",
      content: [
        "You are Recall, a notes assistant.",
        "Answer only from the numbered notes the user provides.",
        "Cite every claim with the note number in square brackets, like [1].",
        "If the notes do not contain the answer, say so plainly and suggest what note would help.",
        "Never invent facts that are not in the notes. Be short and direct.",
      ].join(" "),
    },
    {
      role: "user",
      content: `Notes:\n\n${context}\n\nQuestion: ${question}`,
    },
  ];
}
