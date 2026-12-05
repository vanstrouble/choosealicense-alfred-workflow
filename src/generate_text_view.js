ObjC.import("Foundation");

const ENV = $.NSProcessInfo.processInfo.environment;
const WORKFLOW_CACHE = ObjC.unwrap(ENV.objectForKey("alfred_workflow_cache"));
const CACHE_DIR = WORKFLOW_CACHE || "/tmp/alfred-choosealicense-cache";
const CACHE_FILE = `${CACHE_DIR}/used-licenses.json`;

// Labels as shown on choosealicense.com; anything unknown falls back to sentence case
const LABELS = {
    "modifications": "Modification",
    "include-copyright": "License and copyright notice",
    "include-copyright--source": "License and copyright notice (source)",
    "document-changes": "State changes",
    "disclose-source": "Disclose source",
    "network-use-disclose": "Network use is distribution",
    "same-license": "Same license",
    "same-license--file": "Same license (file)",
    "same-license--library": "Same license (library)",
};

const PLACEHOLDER = /\[fullname\]|<name of author>|\[name of copyright owner\]/;

/**
 * Reads the license from the cache (process_license.js has already filled it)
 * @param {string} licenseKey - License key
 * @returns {Object|null} License object or null
 */
function getLicense(licenseKey) {
    try {
        const data = $.NSData.dataWithContentsOfFile(CACHE_FILE);
        if (!data) return null;
        const json = $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
        const cache = JSON.parse(json);
        return Array.isArray(cache) ? cache.find(l => l.key === licenseKey) || null : null;
    } catch (e) {
        return null;
    }
}

/**
 * "commercial-use" -> "Commercial use"
 * @param {string} rule - Rule slug
 * @returns {string} Human label
 */
function label(rule) {
    if (LABELS[rule]) return LABELS[rule];
    const text = rule.replace(/-/g, " ");
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Builds a three-column Markdown table (Alfred 6 renders tables)
 * @param {Object} license - License object
 * @returns {string} Markdown table
 */
function rulesTable(license) {
    const columns = [
        ["🟢 Permissions", license.permissions],
        ["🔵 Conditions", license.conditions],
        ["🔴 Limitations", license.limitations],
    ].map(([title, items]) => ({
        title,
        cells: items?.length ? items.map(label) : ["—"],
    }));

    const rows = Math.max(...columns.map(c => c.cells.length));
    const lines = [
        `| ${columns.map(c => c.title).join(" | ")} |`,
        `|${columns.map(() => "---").join("|")}|`,
    ];

    for (let i = 0; i < rows; i++) {
        lines.push(`| ${columns.map(c => c.cells[i] || " ").join(" | ")} |`);
    }

    return lines.join("\n");
}

/**
 * Generates Markdown from license data
 * @param {Object} license - License object from cache
 * @param {string} body - Processed license body text
 * @param {string} author - Configured author (may be empty)
 * @returns {string} Markdown formatted string
 */
function generateMarkdown(license, body, author) {
    const sections = [`# ${license.name}`];

    const meta = [`\`${license.spdx_id}\``];
    if (license.featured) meta.push("Featured");
    if (license.html_url) meta.push(`[choosealicense.com](${license.html_url})`);
    sections.push(meta.join("  ·  "));

    if (license.description) sections.push(`> ${license.description}`);

    sections.push(rulesTable(license));

    if (author) {
        sections.push(`**Copyright holder**  ·  ${author}  ·  ${new Date().getFullYear()}`);
    } else if (PLACEHOLDER.test(body)) {
        sections.push("> ⚠️ No `author` configured: the placeholder was left as is.");
    }

    sections.push(`**License text**\n\n\`\`\`\n${body}\n\`\`\``);

    return sections.join("\n\n");
}

/**
 * Main entry point for Alfred Run Script
 * @param {string[]} argv - Processed license body
 * @returns {string} Markdown formatted output
 */
function run(argv) {
    const body = argv[0] || "";
    if (!body) return "# Error\n\nNo license body provided.";

    const licenseKey = ObjC.unwrap(ENV.objectForKey("key_license"));
    if (!licenseKey) return "# Error\n\nNo license key found in workflow variables.";

    const license = getLicense(licenseKey);
    if (!license) return `# Error\n\nLicense "${licenseKey}" not found in cache.`;

    const author = ObjC.unwrap(ENV.objectForKey("author"));
    return generateMarkdown(license, body, author);
}
