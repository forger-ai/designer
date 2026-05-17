---
name: image-creation
description: Use when creating or editing Designer image content. Guides single-frame export-ready visual compositions with clear hierarchy, assets, parameters, and PNG-safe layout.
---

# Image Creation

This skill is for Designer agents creating or editing `image` content.

## Required Pattern

- Use the requested image size, or Designer's default `1200x800` when none is provided.
- Create one finished visual composition, not a landing page or app screen.
- Keep all visible elements inside the stage bounds.
- Use assets through `{{asset:asset_id}}`.
- Use parameters for editable text, colors, and image choices.
- Store reusable palette values as `color` parameters and reference them from CSS with `{{parameter:color_name}}`.

## Visual Guidance

- Establish a clear focal point and reading order.
- Use typography sized for the final PNG, not for a responsive website.
- Avoid decorative clutter that does not support the requested output.
- Use real or user-provided imagery when the output needs to show a specific product, person, place, or object.

## Checks Before Saving

- The PNG export area contains the whole composition.
- Text is readable and does not overlap other elements.
- The image does not depend on external network assets.
- Parameters expose the values a user is likely to edit.
- Reusable design colors are parameters, not hardcoded CSS literals.
