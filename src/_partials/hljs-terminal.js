// Registers a "terminal" language with blargh's highlight.js, for terminal
// sessions in posts. A line starting with a known prompt gets the prompt
// coloured and the command highlighted; every other line is command output
// and stays muted.
//
//   Linux     ❯ , user@host:dir$ , bash-5.2#          command as bash
//   Windows   *Evil-WinRM* PS C:\..> , PS C:\..> ,
//             C:\..>                                  command as PowerShell
//   Tools     SQL> , mysql> , smb: \> , ligolo-ng » ,
//             [Agent : ..] » , msf6 > , meterpreter >  command kept bright
//
// The exact patterns are in terminal-prompts.js; add new prompt styles there.
//
// A command can run past its first line: a trailing \ (bash) or ` (PowerShell),
// python -c " ... " (body as Python), and <<WORD heredocs (body kept bright).
//
// Use it from a post: <% require(path.resolve(path.dirname(inputPath), "../../_partials/hljs-terminal.js")) %>
// then fence terminal blocks with ```terminal.

// Must be the same highlight.js instance blargh loaded, wherever blargh is
// installed, so take it from the module cache.
const loaded = Object.keys(require.cache).find(k => /[\\/]highlight\.js[\\/]lib[\\/]index\.js$/.test(k));
if (!loaded) throw new Error("hljs-terminal: blargh's highlight.js is not loaded");
const hljs = require(loaded);

// Prompt patterns live in one place, shared with scripts/check-code-blocks.cjs
const prompts = require(require("path").join(__dirname, "terminal-prompts.js"));
const BASH_PROMPT = prompts.BASH;
const WIN_PROMPT = prompts.WIN;
const TOOL_PROMPT = prompts.TOOL;

// The heredoc delimiter seen on the command line, so its body ends at the
// matching line. Builds run one file at a time, so module state is safe.
let heredocWord = "";

if (!hljs.getLanguage("terminal")) {
	hljs.registerLanguage("terminal", () => ({
		name: "terminal",
		contains: [
			// python3 -c " on one line, the script on the next ones, " alone to close
			{
				scope: "meta.prompt",
				begin: new RegExp("^" + BASH_PROMPT + String.raw`(?=[^\n]*\s-c\s+"\s*$)`, "m"),
				starts: {
					end: /\s-c\s+"/,
					subLanguage: "bash",
					starts: { end: /^\s*"\s*$/m, excludeEnd: true, subLanguage: "python" },
				},
			},
			// cmd <<WORD on one line, the body, WORD alone to close
			{
				scope: "meta.prompt",
				begin: new RegExp("^" + BASH_PROMPT + String.raw`(?=[^\n]*<<-?\s*['"]?(\w+)['"]?\s*$)`, "m"),
				"on:begin": (m) => { heredocWord = m[1]; },
				starts: {
					end: /(?=\n)/,
					subLanguage: "bash",
					starts: {
						scope: "heredoc",
						end: /^\s*\w+\s*$/m,
						"on:end": (m, resp) => { if (m[0].trim() !== heredocWord) resp.ignoreMatch(); },
					},
				},
			},
			{
				scope: "meta.prompt",
				begin: new RegExp("^" + BASH_PROMPT, "m"),
				// To the end of the line, or further after a backslash continuation
				starts: { end: /[^\\](?=\s*$)/, subLanguage: "bash" },
			},
			{
				scope: "meta.prompt",
				begin: new RegExp("^" + WIN_PROMPT, "m"),
				// PowerShell continues a line with a trailing backtick
				starts: { end: /[^`](?=\s*$)/, subLanguage: "powershell" },
			},
			{
				scope: "meta.prompt",
				begin: new RegExp("^" + TOOL_PROMPT, "m"),
				starts: { scope: "command", end: /[^\\](?=\s*$)/ },
			},
		],
	}));
}

module.exports = hljs;
