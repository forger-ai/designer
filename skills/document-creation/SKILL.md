---
name: document-creation
description: Use when creating or editing Designer doc content. Guides A4 PDF-like HTML documents with explicit pages, print-safe typography, natural page breaks, and faithful preview/export behavior.
---

# Document Creation

This skill is for Designer agents creating or editing `doc` content.

## Default Document Pattern

Create documents as classic PDF pages unless the user explicitly asks for a different style.

- Use A4 portrait content size: `794x1123`.
- Use white pages on a neutral workspace background.
- Use `.designer-doc-page` for each page.
- Use `box-sizing: border-box` and page padding `64px 68px 72px`.
- Keep the useful text width around `658px`.
- Use base text `14px` to `15px` with `line-height: 1.5` to `1.6`.
- Use `h1` around `32px`, not poster or hero scale.
- Use accent color only for headings, thin rules, small labels, or callouts.
- Keep the main structure unframed. Do not put the whole document inside a dark card, dashboard panel, or rounded container.

## Color Parameters

Store document colors as editable `color` parameters and reference them from CSS. Do not hardcode the reusable palette in CSS.

Use clear parameter names such as:

- `page_background`
- `workspace_background`
- `text_color`
- `heading_color`
- `muted_text_color`
- `accent_color`
- `rule_color`
- `toc_background`
- `toc_border_color`

## Page Structure

Use this structure for generated documents:

```html
<article class="designer-doc">
  <section class="designer-doc-page">
    <header class="doc-header">
      <p class="eyebrow">{{parameter:eyebrow}}</p>
      <h1>{{parameter:title}}</h1>
      <p class="lede">{{parameter:summary}}</p>
    </header>
    <section>
      <h2>{{parameter:section}}</h2>
      <p>{{parameter:body}}</p>
    </section>
  </section>
</article>
```

Use additional `.designer-doc-page` sections for multi-page documents. Start a new page between complete sections. Do not split a paragraph, table, or list across pages when you can avoid it.

## CSS Baseline

Use this as the starting point and adapt colors or content density to the user's request:

```css
body {
  margin: 0;
  font-family: Inter, system-ui, sans-serif;
  background: {{parameter:workspace_background}};
  color: {{parameter:text_color}};
}

.designer-doc {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.designer-doc-page {
  width: 794px;
  min-height: 1123px;
  box-sizing: border-box;
  padding: 64px 68px 72px;
  background: {{parameter:page_background}};
  color: {{parameter:text_color}};
  page-break-after: always;
  break-after: page;
}

.designer-doc-page:last-child {
  page-break-after: auto;
  break-after: auto;
}

h1 {
  margin: 0;
  color: {{parameter:heading_color}};
  font-size: 32px;
  line-height: 1.15;
  letter-spacing: 0;
}

h2 {
  margin: 28px 0 10px;
  color: {{parameter:accent_color}};
  font-size: 18px;
  line-height: 1.25;
  letter-spacing: 0;
}

p,
li {
  font-size: 14px;
  line-height: 1.55;
}
```

## Checks Before Saving

- The document looks like pages, not an app screen.
- Page sections fit within A4 dimensions.
- Preview and exported PDF have matching relative text size.
- Every asset uses `{{asset:asset_id}}`; every editable value uses `{{parameter:name}}`.
- Reusable colors are `color` parameters and CSS references those tokens.
