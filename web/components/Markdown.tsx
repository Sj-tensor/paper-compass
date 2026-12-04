"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

/** With onCite, [2] and [1, 3] become buttons. Numbers above `cites` are dropped, because no such paper exists. */
export function Markdown({ text, cites = 0, onCite }: { text: string; cites?: number; onCite?: (n: number) => void }) {
  const src = onCite
    ? text.replace(/\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g, (_, ns: string) => ns.split(",").map(Number).filter((n) => n >= 1 && n <= cites).map((n) => `[${n}](#cite-${n})`).join(" "))
    : text;
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={{
        a: ({ href, children }) => onCite && href?.startsWith("#cite-")
          ? <button className="cite" aria-label={`Open paper ${href.slice(6)}`} onClick={() => onCite(+href.slice(6))}>{children}</button>
          : <a href={href} target="_blank" rel="noreferrer">{children}</a>,
      }}>{src}</ReactMarkdown>
    </div>
  );
}
