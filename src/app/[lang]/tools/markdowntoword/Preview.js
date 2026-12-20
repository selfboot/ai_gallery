import { useEffect, useRef } from "react";
import { localImage } from "./images";

function ImagePreview({ file, label }) {
  const image = useRef(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!file) return <span className="break-all text-amber-800">{label}</span>;
  // Blob previews stay local to this tab.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} alt={label} className="max-h-40 max-w-full object-contain" />;
}

export default function Preview({ tree, files, styles }) {
  function render(node, key, context) {
    const childContext = node.type === "table" || node.type === "list" ? node : context;
    const children = node.children?.map((item, i) => render(item, i, childContext));
    switch (node.type) {
      case "heading":
        return <div key={key} className="mb-2 mt-4 font-bold leading-tight text-slate-800 first:mt-0"
          style={{ fontSize: [26, 21, 18, 16, 15, 14][node.depth - 1], ...styles["heading" + node.depth] }}>{children}</div>;
      case "paragraph": return <p key={key} className="mb-2 whitespace-pre-wrap">{children}</p>;
      case "strong": return <strong key={key}>{children}</strong>;
      case "emphasis": return <em key={key}>{children}</em>;
      case "delete": return <del key={key}>{children}</del>;
      case "blockquote": return <blockquote key={key} className="my-3 border-l-4 border-blue-300 pl-3 text-slate-600" style={styles.quote}>{children}</blockquote>;
      case "list": return node.ordered
        ? <ol key={key} start={node.start} className="mb-3 list-decimal pl-6">{children}</ol>
        : <ul key={key} className="mb-3 list-disc pl-6">{children}</ul>;
      case "listItem": {
        if (node.checked == null) return <li key={key}>{children}</li>;
        return <li key={key} className={context.ordered ? "[&>p]:inline" : "list-none [&>p]:inline"}>
          {node.checked ? "☑ " : "☐ "}{children}
        </li>;
      }
      case "link":
      case "linkReference": return <span key={key} className="text-blue-700 underline">{children}</span>;
      case "table": return <div key={key} className="my-3 overflow-auto"><table className="w-full border-collapse text-sm">
        <tbody className="[&>tr:first-child]:bg-blue-50 [&>tr:first-child]:font-semibold">{children}</tbody></table></div>;
      case "tableRow": return <tr key={key}>{children}</tr>;
      case "tableCell": return <td key={key} style={{ textAlign: context.align[key] }} className="border border-slate-300 px-2 py-1">{children}</td>;
      case "image":
      case "imageReference": {
        const path = node.url;
        return <ImagePreview key={key} label={node.alt || path} file={localImage(path, files)} />;
      }
      case "break": return <br key={key} />;
      case "thematicBreak": return <hr key={key} className="my-3" />;
      case "math":
      case "code": return <pre key={key} className="my-2 overflow-auto rounded bg-slate-100 p-3 text-sm" style={styles.code}>{node.value}</pre>;
      case "inlineMath":
      case "inlineCode": return <code key={key} className="rounded bg-slate-100 px-1 text-sm">{node.value}</code>;
      case "footnoteReference": return "[^" + node.identifier + "]";
      default: return node.value || children;
    }
  }
  return <div className="break-words text-[15px] leading-7 text-slate-700" style={styles.normal}>{tree.children.map((node, i) => render(node, i))}</div>;
}
