import React from "react";

const TOKEN_RE =
  /(https?:\/\/[^\s<>()]+|\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g;

function renderInline(line: string, isUser: boolean, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;

  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith("http://") || token.startsWith("https://")) {
      const cleanUrl = token.replace(/[.,;:!?)]+$/, "");
      const trailing = token.slice(cleanUrl.length);
      nodes.push(
        <a
          key={key}
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={
            isUser
              ? "underline decoration-white/70 underline-offset-2 hover:decoration-white"
              : "text-[var(--ig-accent)] underline decoration-[var(--ig-accent)]/60 underline-offset-2 hover:decoration-[var(--ig-accent)]"
          }
        >
          {cleanUrl}
        </a>
      );
      if (trailing) nodes.push(trailing);
    } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith("_") && token.endsWith("_") && token.length > 2) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("~") && token.endsWith("~") && token.length > 2) {
      nodes.push(
        <s key={key} className="opacity-75">
          {token.slice(1, -1)}
        </s>
      );
    } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      nodes.push(
        <code
          key={key}
          className={`rounded px-1.5 py-0.5 font-mono text-[0.85em] ${
            isUser ? "bg-white/15 text-white" : "bg-black/10 dark:bg-white/10"
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

export default function RichText({
  text,
  isUser = false,
  className = "",
}: {
  text: string;
  isUser?: boolean;
  className?: string;
}) {
  const lines = text.split("\n");
  return (
    <div className={`whitespace-pre-wrap break-words ${className}`}>
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {renderInline(line, isUser, `l${i}`)}
          {i < lines.length - 1 && "\n"}
        </React.Fragment>
      ))}
    </div>
  );
}
