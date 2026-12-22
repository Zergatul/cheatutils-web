# CheatUtils Web

This repository contains the shared CheatUtils web interface, including the main page, reusable components, styles, loaders and assets.

The mod combines this repository's `web/` directory with its own `common/resources/web/` at the same URL paths. Each Minecraft branch supplies `modules.js` and its module implementations. Keep each relative path in only one repository.

The browser loads the files directly. No frontend build step is required.
