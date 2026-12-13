#!/usr/bin/env python3
"""Configure the Utilibre web edition in a checked-out Graphite source tree."""
from pathlib import Path
import json
import re
import shutil
import sys

frontend = Path(sys.argv[1]).resolve()
assert (frontend / "wrapper/pkg/graphite_wasm_wrapper_bg.wasm").is_file()
assert (frontend / "public/licenses/tabler-icons-MIT.txt").is_file()

index = frontend / "index.html"
html = index.read_text()
html = html.replace("<html>", '<html lang="en">', 1)
html = re.sub(
    r'\t\t<link rel="apple-touch-icon".*?\t\t<link rel="mask-icon"[^\n]*\n',
    '\t\t<link rel="icon" type="image/svg+xml" href="/favicon.svg" />\n'
    '\t\t<link rel="manifest" href="/site.webmanifest" />\n',
    html,
    count=1,
    flags=re.S,
)
html = html.replace("<title>Graphite</title>", "<title>Utilibre Vector</title>")
html = html.replace('content="Graphite"', 'content="Utilibre Vector"')
html = html.replace(
    'Graphite is an open source vector graphics editor and procedural design engine. '
    'Create and animate with a nondestructive editing workflow that combines layer-based '
    'compositing with node-based generative design.',
    'Draw and export vector artwork in your browser with Utilibre Vector, an editor based on Graphite.',
)
index.write_text(html)

welcome = frontend / "src/components/panels/Welcome.svelte"
template = welcome.read_text()
template = template.replace('\timport TextLabel from "/src/components/widgets/labels/TextLabel.svelte";\n', "")
template = template.replace(
    '<IconLabel icon="GraphiteLogotype" />',
    '<IconLabel icon="GraphiteLogotype" />\n'
    '\t\t\t\t<div>\n'
    '\t\t\t\t\t<h1>Utilibre Vector</h1>\n'
    '\t\t\t\t\t<p>Based on the open-source Graphite editor</p>\n'
    '\t\t\t\t</div>',
)
template = template.replace(
    '\t\t\t\t<WidgetLayout layout={$welcomeScreenButtonsLayout} layoutTarget="WelcomeScreenButtons" />\n\t\t\t</LayoutRow>',
    '\t\t\t\t<WidgetLayout layout={$welcomeScreenButtonsLayout} layoutTarget="WelcomeScreenButtons" />\n'
    '\t\t\t</LayoutRow>\n'
    '\t\t\t<a class="source-link" href="/utilibre-source/">Source and licenses</a>',
)
start = template.index('\t<LayoutCol class="bottom-message">')
end = template.index('\n\t</LayoutCol>', start) + len('\n\t</LayoutCol>')
template = template[:start] + template[end:]
template = template.replace('\t<LayoutCol class="top-spacer"></LayoutCol>\n', "")
template = template.replace("justify-content: space-between;", "justify-content: center;", 1)
template = re.sub(r'\n\t\t\.top-spacer \{.*?(?=\n\t\}\n</style>)', '', template, flags=re.S)

template = template.replace(
    '''\t\t\t\t\tsvg {
\t\t\t\t\t\twidth: auto;
\t\t\t\t\t\theight: 120px;
\t\t\t\t\t}''',
    '''\t\t\t\t\tgap: 10px;
\t\t\t\t\talign-items: center;

\t\t\t\t\tsvg {
\t\t\t\t\t\twidth: 52px;
\t\t\t\t\t\theight: 52px;
\t\t\t\t\t}

\t\t\t\t\th1 {
\t\t\t\t\t\tmargin: 0;
\t\t\t\t\t\tfont-size: 34px;
\t\t\t\t\t\tline-height: 1.08;
\t\t\t\t\t\tcolor: #f0eee9;
\t\t\t\t\t}

\t\t\t\t\tp {
\t\t\t\t\t\tmargin: 6px 0 0;
\t\t\t\t\t\tcolor: #bfb9b0;
\t\t\t\t\t\tfont-size: 14px;
\t\t\t\t\t\tline-height: 1.3;
\t\t\t\t\t}''',
)
template = template.replace(
    "\t\t\t\t.actions {",
    "\t\t\t\t.source-link {\n"
    "\t\t\t\t\tmargin-top: 16px;\n"
    "\t\t\t\t\tcolor: #bfb9b0;\n"
    "\t\t\t\t\ttext-decoration: underline;\n"
    "\t\t\t\t}\n\n"
    "\t\t\t\t.actions {",
)
welcome.write_text(template)

vite = frontend / "vite.config.ts"
config = vite.read_text()
config = re.sub(r'^\t\t\t\t\{ find: /.*branding.*?\},\n', "", config, flags=re.M)
config = config.replace('\t\t{ source: "../branding/favicons", urlPrefix: "" },\n', "")
config = config.replace(
    '\t\t\t\texecSync("cargo run -p third-party-licenses", { stdio: "inherit" });',
    '\t\t\t\tif (!process.env.UTILIBRE_VERIFIED_LICENSES) {\n'
    '\t\t\t\t\texecSync("cargo run -p third-party-licenses", { stdio: "inherit" });\n'
    '\t\t\t\t}\n'
    '\t\t\t\tif (!existsSync(path.resolve(projectRootDir, "third-party-licenses.txt"))) {\n'
    '\t\t\t\t\tthrow new Error("Missing verified third-party notices");\n'
    '\t\t\t\t}',
)
vite.write_text(config)

public = frontend / "public"
(public / "site.webmanifest").write_text(json.dumps({
    "name": "Utilibre Vector",
    "short_name": "Utilibre Vector",
    "start_url": "/",
    "display": "standalone",
    "theme_color": "#222222",
    "background_color": "#222222",
    "icons": [{"src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml"}],
}, indent=2) + "\n")

for license_name in ("LICENSE-MIT", "LICENSE-APACHE"):
    shutil.copyfile(frontend.parent / license_name, public / "licenses" / f"graphite-{license_name}.txt")
for package_name in ("svelte", "vite"):
    shutil.copyfile(frontend / "node_modules" / package_name / "LICENSE.md",
                    public / "licenses" / f"{package_name}-LICENSE.txt")

(public / "licenses" / "NOTICE.txt").write_text(
    "Utilibre Vector is an independently hosted edition of the Graphite editor.\n"
    "Graphite source is offered under MIT or Apache-2.0.\n"
    "Utilibre adapted icons, identity, asset hosting and font loading.\n"
    "The outlined icons derive from Tabler Icons, distributed under MIT.\n"
    "See icon-provenance.json for individual mappings and third-party-licenses.txt for dependencies.\n"
)
