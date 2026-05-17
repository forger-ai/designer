---
name: local-app-development
description: Use when developing, testing, updating, or troubleshooting a Forger app through the Desktop local dev catalog. Covers FORGER_LOCAL_APPS and .version.dev update conventions for desktop dev update visibility.
---

# Local App Development

This skill is for the agent, not for the end user.

Use it when working on a Forger app that needs to be tested from Forger Desktop
in local development mode, installed from the local dev catalog, or updated in a
Desktop dev workspace.

## Desktop Dev Catalog

Forger Desktop reads local app repositories in development through the
`FORGER_LOCAL_APPS` environment variable.

`FORGER_LOCAL_APPS` is a comma-separated list of absolute app repository paths.
Each listed path must point to an app folder that contains a valid
`manifest.json`.

Example shape:

```text
FORGER_LOCAL_APPS=/absolute/path/to/apps/designer,/absolute/path/to/apps/recipes
```

Desktop must run in development mode and inherit this environment variable for
the local dev catalog to include those apps. When this is configured, Desktop
serves local app entries as dev catalog apps, using the app manifest plus local
dev version metadata.

## Dev Version Updates

After an app update that should be visible from Forger Desktop dev, update the
app's `.version.dev` file.

Use the current version being worked on plus a timestamp in this exact pattern:

```text
<current-version>-dev.YYYYMMDDHHMMSS
```

For Designer on the current dev line, that means values shaped like:

```text
0.1.1-dev.20260507131758
```

Use local time for the timestamp unless a project-specific release instruction
says otherwise.

The timestamp must include date and time. A date-only suffix can compare
incorrectly and may not appear newer to Desktop dev when testing repeated local
updates.

## Practical Procedure

When finishing a local dev app change:

- confirm the app path is included in Desktop's `FORGER_LOCAL_APPS`;
- update `.version.dev` using `YYYYMMDDHHMMSS`;
- keep the version base aligned with the current dev version line;
- do not edit the installed app copy in the user's Forger dev workspace unless
  the user explicitly asks for that installed copy to be changed.

These are internal agent steps. Do not present environment setup, file paths, or
commands as normal end-user instructions unless the user explicitly asks for
technical details.
