"use client";

import { useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownMessageProps {
  content: string;
  isDark: boolean;
  showHealthNote?: boolean;
}

function sanitizeUrl(href?: string): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:")
  ) {
    return trimmed;
  }
  return undefined;
}

function CodeBlock({
  code,
  language,
  isDark,
}: {
  code: string;
  language?: string;
  isDark: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div
      className={`my-3 overflow-hidden rounded-xl border text-xs ${
        isDark
          ? "border-[#343A4B] bg-[#12151D]"
          : "border-[#DFD7C2] bg-[#FAF6EC]"
      }`}
    >
      <div
        className={`flex items-center justify-between border-b px-3 py-1.5 text-[11px] font-medium ${
          isDark
            ? "border-[#343A4B] bg-[#1A1E29] text-[#A7A296]"
            : "border-[#E5DEC9] bg-[#F2ECE0] text-[#6B655B]"
        }`}
      >
        <span className="uppercase tracking-wider">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="cursor-pointer rounded px-2 py-0.5 transition hover:bg-black/10"
          aria-label="Copy code block"
        >
          {copied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12.5px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function MarkdownMessage({
  content,
  isDark,
  showHealthNote = false,
}: MarkdownMessageProps) {
  return (
    <div className="space-y-3 text-sm leading-[1.65] break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 font-serif text-lg font-semibold first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 font-serif text-base font-semibold first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 mb-1.5 font-serif text-[15px] font-semibold first:mt-0">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-3 mb-1 text-sm font-semibold first:mt-0">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1.5 pl-5 last:mb-0">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1.5 pl-5 last:mb-0">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote
              className={`my-3 border-l-2 pl-3 italic ${
                isDark
                  ? "border-[#C48B28] text-[#C5BFB2]"
                  : "border-[#C48B28] text-[#5C564D]"
              }`}
            >
              {children}
            </blockquote>
          ),
          hr: () => (
            <hr
              className={`my-3 border-t ${
                isDark ? "border-[#2A2F3D]" : "border-[#E5DEC9]"
              }`}
            />
          ),
          a: ({ href, children }) => {
            const safeHref = sanitizeUrl(href);
            if (!safeHref) {
              return <span className="underline">{children}</span>;
            }
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#B88424] underline underline-offset-2 hover:text-[#9A6B19]"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-[#DFD7C2]/70">
              <table className="min-w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead
              className={
                isDark ? "bg-[#252B3B] text-[#F4EFE6]" : "bg-[#F3EDE0] text-[#1A2234]"
              }
            >
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-[#DFD7C2]/60 px-3 py-2 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[#DFD7C2]/40 px-3 py-2 align-top">
              {children}
            </td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }: { className?: string; children?: ReactNode }) => {
            const rawText = String(children ?? "").replace(/\n$/, "");
            const match = /language-([\w-]+)/.exec(className || "");
            const isBlock = Boolean(match) || rawText.includes("\n");

            if (isBlock) {
              return (
                <CodeBlock
                  code={rawText}
                  language={match?.[1]}
                  isDark={isDark}
                />
              );
            }

            return (
              <code
                className={`rounded px-1.5 py-0.5 font-mono text-[12.5px] ${
                  isDark
                    ? "bg-[#262C3B] text-[#F4EFE6]"
                    : "bg-[#F2ECE0] text-[#1A2234]"
                }`}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>

      {showHealthNote && (
        <div
          className={`mt-3 rounded-lg border px-3 py-2 text-xs leading-relaxed ${
            isDark
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-emerald-700/20 bg-emerald-50 text-emerald-900"
          }`}
        >
          <span className="font-semibold">Health Note:</span> General educational
          information only — not a medical diagnosis or treatment. For urgent or
          emergency symptoms, contact your local emergency medical services.
        </div>
      )}
    </div>
  );
}
