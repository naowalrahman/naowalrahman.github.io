---
title: Diagrams, Details and Code
subtitle: Everything a plain `.md` post can hold
description: A copyable example of HTML, SVG, a Mermaid diagram and highlighted code in an ordinary Markdown post.
date: 2026-12-07
draft: true
---

<!-- Author notes like this one are stripped at build time and never reach readers. -->

Plain Markdown posts take GitHub-flavored Markdown, math such as $e^{i\pi} + 1 = 0$, and any HTML you write yourself.

## Collapsible notes

<details>
<summary>Why are diagrams drawn at build time?</summary>

Readers get a finished SVG: there is nothing to download or lay out in their browser, and it reads the same with JavaScript turned off.

</details>

## Hand-written SVG

<svg viewBox="0 0 240 80" width="240" height="80" role="img" aria-label="Three circles, growing from left to right">
  <circle cx="40" cy="40" r="10" style="fill: var(--accent)" />
  <circle cx="110" cy="40" r="18" style="fill: var(--rose)" />
  <circle cx="190" cy="40" r="28" style="fill: var(--mint)" />
</svg>

## A Mermaid diagram

```mermaid
flowchart LR
    accTitle: How a post reaches readers
    accDescr: A Markdown file in src/posts/content is built into static HTML, which GitHub Pages serves.
    post[Markdown file] --> build[astro build]
    build --> html[Static HTML]
    html --> pages[GitHub Pages]
```

## Highlighted code

```ts
export function greet(name: string): string {
    return `Hello, ${name}!`;
}
```
