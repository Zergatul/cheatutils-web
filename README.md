# CheatUtils Web

This repository contains the shared CheatUtils web interface, including the main page, reusable components, styles, loaders and assets.

The mod combines this repository's `web/` directory with its own `common/resources/web/` at the same URL paths. Each Minecraft branch supplies `modules.js` and its module implementations. Keep each relative path in only one repository.

The browser loads the files directly. No frontend build step is required.

## Styling

[Classic](web/css/themes/classic.css) defines the default theme on `:root`. Shared styles and lazily loaded components use these custom properties directly. Choose a property by its purpose, even when two values happen to match in Classic. For example, `--header-background` and `--button-text` can change independently.

To add a theme, link its stylesheet in [index.html](web/index.html) with `data-theme-name="Compact"`. The palette menu reads the name from the link and uses its lowercase form as the ID. Override the properties that change under `:root[data-theme="compact"]`. Use `color-scheme` for native browser controls. See [Dark](web/css/themes/dark.css) for an example.

The selection is stored in `localStorage` under `cheatutils.theme` for the current browser origin. Classic is the default.

[base.css](web/css/base.css) keeps aliases for existing Minecraft branch styles. Use the semantic names from Classic in new components.
