---
name: presentation-creation
description: Use when creating or editing Designer presentation content. Guides 1920x1080 slide decks with editable slides, readable type, and export-safe page composition.
---

# Presentation Creation

This skill is for Designer agents creating or editing `presentation` content.

## Required Pattern

- Use 1920x1080 landscape content.
- Treat each slide as an independently editable surface.
- Use slide parameters for slide-specific text, numbers, images, and colors.
- Keep global parameters for deck-wide theme values.
- Store deck theme colors as global `color` parameters and reference them from CSS with `{{parameter:color_name}}`.
- Use assets through `{{asset:asset_id}}`.

## Slide Design

- Make each slide clear at presentation distance.
- Use large but controlled type: titles usually `72px` to `112px`, body text `34px` to `46px`.
- Keep enough whitespace for scanning.
- Avoid dense document-style pages unless the user requests a report-like deck.
- Use consistent placement, color, and hierarchy across slides.

## Checks Before Saving

- Every slide fits inside 1920x1080 without overflow.
- Slides export cleanly to PDF.
- Repeated layouts use consistent classes and parameters.
- Reusable theme colors are parameters, not hardcoded CSS literals.
- The deck tells a coherent sequence, not unrelated posters.
