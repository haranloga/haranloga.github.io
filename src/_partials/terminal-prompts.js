// Prompt patterns for ```terminal code blocks. Shared by the highlighter
// (hljs-terminal.js) and the build check (scripts/check-code-blocks.cjs), so
// a prompt the check accepts is always one the highlighter colours.
// Add new prompt styles here, then run: node scripts/check-code-blocks.cjs

// Linux shells; the command is highlighted as bash
const BASH = String.raw`(?:❯ |[\w.-]+@[\w.-]+:\S*[$#] |bash-[\d.]+# )`;

// Evil-WinRM, PowerShell and cmd; the command is highlighted as PowerShell
const WIN = String.raw`(?:\*Evil-WinRM\* PS[^>\n]*> |PS [A-Za-z]:\\[^>\n]*> |[A-Za-z]:\\[^>\n]*> )`;

// Tool consoles; the command is kept bright without a grammar
const TOOL = String.raw`(?:SQL> |mysql> |sqlite> |smb: \\[^>\n]*> |ligolo-ng » |\[Agent : [^\]\n]*\] » |msf\d? [^>\n]*> |meterpreter > )`;

const ANY = new RegExp("^(?:" + BASH + "|" + WIN + "|" + TOOL + ")");

module.exports = { BASH, WIN, TOOL, ANY };
