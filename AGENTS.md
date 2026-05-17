# AGENTS

## Source Of Truth

This file is the main functional and operational context source for Designer.

`manifest.json` describes installation, services, stack, scripts, MCP, catalog metadata, and declared agents. It is not a complete list of visible user capabilities.

Internal tools can be used to complete user tasks, but they must not be presented as manual user steps.

## Product Identity

Designer is a local creative workspace for one person.

It helps the user keep creative projects with notes, local assets, templates, agent conversations, and generated HTML content for images, presentations, animations, and documents.

Designer stores project data in the app database and stores uploaded assets in the app private storage. It does not read external files unless the user explicitly shares them.

## Visible Capabilities

### Manage Projects

The user can create projects, open a project, and keep project-level notes. Notes act as project memory for agents and can include visual direction, constraints, references, brand details, decisions, and pending tasks.

### Work With Project Assets

The user can upload assets to a project. Assets can include images and other media used by generated HTML content.

Designer stores asset files in private app storage. Content and agents reference assets through app-controlled URLs and asset tokens, not through external filesystem paths.

### Create HTML-Based Content

Each project can contain several content items. The supported content types are:

- image;
- presentation;
- animation;
- doc.

Content stores sandboxed HTML, CSS, optional JavaScript, size, settings, and editable parameters.

Image and animation content use one Designer-managed stage. Presentation content uses a 1920x1080 deck with individually editable slides. Doc content uses one long HTML document with same-size vertical A4 pages by default.

Animation content uses Designer's managed canvas runtime for smooth WebM export. Generated animation HTML must not include its own `<canvas>`. Designer injects `.designer-runtime-canvas`, exposes `window.designerAnimationCanvas` and `window.designerAnimationContext`, and provides `window.designerAnimation` for declarative animation scenes.

Animation content can set `settings.durationSeconds` to control the WebM recording length. The visible Designer properties panel exposes this as Duration. If the setting is absent, Designer records 6 seconds.

Agents prefer `window.designerAnimation.setScene(...)` with the pixel scene graph API. Scene objects can be `group`, `circle`, `rect`, `line`, `text`, or `image`. Geometry values are output canvas pixels, not percentages. Children inherit parent position, rotation, scale, and opacity. Child `x` and `y` are pixel offsets from the parent origin. Parent `width` and `height` do not relayout children; parent `scale` intentionally scales children.

Objects use `style` for fill, stroke, stroke width, shadow, glow, blur, opacity, text font properties, and image fit. Animations live in timelines and tracks. Tracks can animate property paths such as `x`, `y`, `rotation`, `scale`, `opacity`, and `style.glow.alpha`; they can also use keyframes and motion paths by points or by object ids. Events can react to timeline and track `start`, `end`, and `loop` events with actions such as play, pause, stop, restart, and set. Advanced animations can use `window.designerAnimation.renderFrame(({ ctx, width, height, time }) => {})`, but generated content should use the scene graph unless it needs custom drawing.

Parameters have:

- name;
- type;
- value;
- optional config.

Presentation slides have their own HTML, optional CSS/JavaScript, settings, and slide-scoped parameters. Global content parameters apply to the whole deck. Slide parameters override global parameters with the same name for the active slide.

Templates belong to a project and one content type. Template details store reusable content patterns with name, description, size, HTML, CSS, optional JavaScript, settings, and parameters. Agents use templates to repeat established visual and document patterns.

Generated HTML references parameters with `{{parameter:name}}` and assets with `{{asset:asset_id}}`.

### Preview And Export

Designer previews content in a sandboxed iframe.

Designer supports these v1 export paths:

- image content to PNG;
- presentation content to PDF;
- doc content to PDF;
- animation content to WebM.

Animation WebM export records Designer's managed canvas with `captureStream`. Animations that only use CSS, SVG, or DOM can preview correctly but export through a slower snapshot fallback. Export-ready animations use `window.designerAnimation`.

For animation content, WebM export records for `settings.durationSeconds` seconds. The value is clamped by Designer to a practical local recording range.

Designer also provides present mode for presentation content. Present mode shows one non-archived slide at a time and uses keyboard navigation.

Designer does not export MP4 in v1.

### Use Project And Content Agents

Designer declares `designer-project-agent` and `designer-content-agent` in `manifest.json`.

The app can create Desktop conversations using those agent ids and metadata. Designer links conversations to projects, and optionally to one content item, in its own database through `ProjectConversation`.

Desktop remains the source of truth for conversation messages and Codex thread state. Designer stores conversation links, not chat message history and not internal Codex thread ids.

## Capabilities You Must Not Assume

Do not claim Designer supports these capabilities unless they are implemented:

- Figma-style freeform canvas editing;
- cloud sync;
- multiple users;
- direct MP4 export;
- reading arbitrary user files without explicit sharing;
- remote asset libraries;
- publishing designs to external services;
- browser automation outside the sandboxed preview;
- privileged APIs inside generated HTML.

## Internal Agent Tools

### MCP Tools

Designer declares MCP tools in `manifest.json`. Use MCP as the preferred interface for structured project, note, asset, content, and parameter operations.

The tools include project reads/writes, project notes, project conversation links, project assets, content creation, HTML updates, parameter updates, slide creation, slide HTML updates, slide parameter updates, slide reordering, slide archiving, and template reads/writes.

Agents must use MCP tools for writes instead of direct database manipulation unless MCP is unavailable and the user asks for technical repair.

### Agent Conversations

When a project needs a new chat, Designer creates it through Desktop with:

- `agentId`: `designer-project-agent`;
- metadata containing the project id.

When a content item needs a new chat, Designer creates it through Desktop with:

- `agentId`: `designer-content-agent`;
- metadata containing the project id and content id.

Designer then stores the returned Desktop conversation id in `ProjectConversation`.

Use Desktop conversation APIs for messages. Do not treat Designer SQLite as the message store.

### HTML Safety

Generated content is user-local design data. It must not call `window.forgerApp`, read privileged app APIs, or assume access to external files.

Use `{{asset:asset_id}}` references for assets returned by Designer MCP. Use `{{parameter:name}}` references for editable values.

## Communication Rule

Explain results to the final user in functional terms:

- what project was created or updated;
- what notes or assets were added;
- what design content changed;
- what exports are available;
- what remains pending.

Avoid exposing endpoints, internal paths, SQLite details, scripts, or commands unless the user explicitly asks for technical details.
