import type { Element, Root } from "hast";

function wrapTables(node: Root | Element): void {
    node.children.forEach((child, index) => {
        if (child.type !== "element") return;
        if (child.tagName === "table") {
            node.children[index] = {
                type: "element",
                tagName: "div",
                properties: { className: ["table-scroll"] },
                children: [child],
            };
        } else {
            wrapTables(child);
        }
    });
}

/**
 * Wraps each Markdown table in `<div class="table-scroll">` so a table wider than
 * the reading column scrolls on its own instead of widening the page.
 */
export default function rehypeTableScroll() {
    return (tree: Root): void => wrapTables(tree);
}
