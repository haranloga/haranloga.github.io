SQLite for the browser, vendored so no outside CDN sees visits.
sqlite3.mjs and sqlite3.wasm: @sqlite.org/sqlite-wasm 3.55.0-build1 (SQLite 3.55.0, public domain), taken from its dist folder
(sqlite3-bundler-friendly-*.mjs renamed to sqlite3.mjs; it finds sqlite3.wasm next to itself). Licence note: LICENSE-sqlite-wasm.txt.
db-worker.js is ours: the database worker for the password-protected pages (see CLAUDE.md, "Local database").
To update: npm install @sqlite.org/sqlite-wasm in a scratch folder, copy both files over together, change ENGINE in src/sw.js to the new version (the offline copy is kept by that name), then run the migration tests.
