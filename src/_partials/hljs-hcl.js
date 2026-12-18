// Registers an "hcl" language (aliases terraform, tf) with blargh's highlight.js, which has none.
// Used for Terraform code in the locked books: comments, strings with ${...}, heredocs, block
// keywords, attribute names, functions, numbers and true / false / null.
const loaded = Object.keys(require.cache).find((k) => /[\\/]highlight\.js[\\/]lib[\\/]index\.js$/.test(k));
if (!loaded) throw new Error("hljs-hcl: blargh's highlight.js is not loaded");
const hljs = require(loaded);

hljs.registerLanguage("hcl", (hl) => {
    const INTERP = {
        className: "subst", begin: /\$\{/, end: /\}/, keywords: { literal: "true false null", built_in: "var local data module path each count self terraform" },
        contains: [{ className: "number", begin: /\b\d+(\.\d+)?\b/ }, { className: "title.function", begin: /\b[a-z_][a-z0-9_]*(?=\()/ }],
    };
    const STRING = { className: "string", begin: /"/, end: /"/, contains: [{ begin: /\./ }, INTERP, { className: "subst", begin: /%\{/, end: /\}/ }] };
    return {
        name: "HCL", aliases: ["terraform", "tf", "tfvars"],
        keywords: {
            keyword: "resource variable data module output provider terraform locals moved import check dynamic for in if else endif endfor for_each lifecycle provisioner backend",
            literal: "true false null",
            built_in: "var local path each count self",
        },
        contains: [
            hl.HASH_COMMENT_MODE, hl.C_LINE_COMMENT_MODE, hl.C_BLOCK_COMMENT_MODE,
            {
                begin: /<<-?\s*(?=\w+)/,
                starts: { contains: [hl.END_SAME_AS_BEGIN({ begin: /(\w+)/, end: /(\w+)/, className: "string" })] },
            },
            STRING,
            { className: "number", begin: /\b\d+(\.\d+)?\b/, relevance: 0 },
            { className: "title.function", begin: /\b[a-z_][a-z0-9_]*(?=\()/, relevance: 0 },
            { className: "attr", begin: /^\s*[A-Za-z_][\w-]*(?=\s*=[^=>])/, relevance: 0 },
            { className: "operator", begin: /=>|==|!=|<=|>=|&&|\|\||\?|:/, relevance: 0 },
        ],
    };
});
