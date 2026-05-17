---
name: animation-creation
description: Use when creating or editing Designer animation content. Guides export-ready animations that use Designer's managed canvas runtime and duration settings.
---

# Animation Creation

This skill is for Designer agents creating or editing `animation` content.

## Required Pattern

- Do not add a `<canvas>` element in generated HTML.
- Designer injects `.designer-runtime-canvas` and exposes `window.designerAnimation`.
- Prefer `window.designerAnimation.setScene(...)` for export-ready animation.
- Use `settings.durationSeconds` when the user asks for a duration.
- Keep object geometry in output canvas pixels.
- Use scene objects: `group`, `circle`, `rect`, `line`, `text`, and `image`.
- Use timelines and tracks for movement, opacity, scale, rotation, glow, and motion paths.
- Store reusable palette values as `color` parameters and reference them in CSS or scene style fields with `{{parameter:color_name}}`.

## Visual Guidance

- Build the actual moving scene as the first screen.
- Keep text readable at export size.
- Use image assets through `{{asset:asset_id}}`.
- Use `renderFrame` only when the scene graph cannot express the requested effect.

## Checks Before Saving

- The animation has no custom canvas in HTML.
- `window.designerAnimation.setScene(...)` runs without preview errors.
- The requested duration is present in settings when relevant.
- Reusable animation colors are parameters, not hardcoded literals.
- The scene is visible at the content width and height.
