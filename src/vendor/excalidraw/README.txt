# Vendored Excalidraw (for Sketch Studio)

Used by `src/sketch.js`, loaded only when a sketch opens. Kept on this site so it runs under the locked pages' CSP (`script-src 'self'`) and works offline.

- `@excalidraw/excalidraw` 0.17.6, `dist/excalidraw.production.min.js` and `dist/excalidraw-assets/` (MIT, see `LICENSE.excalidraw`). The `excalidraw-assets-dev` and `locales` folders are left out (English is built in).
- `react` and `react-dom` 18.3.1 UMD production builds (MIT, see `LICENSE.react`).
- One change: in `excalidraw-assets/vendor-677e88ca78c86bddf13d.js`, DOMPurify's template regex was rewritten from `<%...%>` to `<[%]...[%]>` (same matches). The site's templating (blargh) reads every `.js` file, and those two markers would break the build.
- To update: replace the files with a new release, re-apply the change above, check that no `<%` or `%>` is left (`grep -c`), and run `tests/e2e/specs/sketch.spec.js`.
