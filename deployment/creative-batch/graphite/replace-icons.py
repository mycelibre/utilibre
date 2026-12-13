#!/usr/bin/env python3
"""Build a redistributable icon set from Tabler SVGs and the Utilibre mark."""
from pathlib import Path
import argparse
import collections
import html
import json
import re
import shutil

ICON_IMPORT = re.compile(r'(?m)^import (\w+) from "/\.\./branding/assets/([^"]+\.svg)";$')
ALIASES = {
    "add": "plus", "checkmark": "check", "clipped": "scissors",
    "close": "x", "close-all": "squares-diagonal", "close-x": "x",
    "delay": "clock", "dot-thick": "point", "dropdown-arrow": "chevron-down",
    "edit-12px": "pencil", "edit": "pencil", "failure": "circle-x",
    "fullscreen-enter": "maximize", "fullscreen-exit": "minimize",
    "grid-dotted": "grid-dots", "grid": "layout-grid", "info": "info-circle",
    "license-12px": "license", "overlays": "layers-intersect",
    "remove": "minus", "snapping": "magnet", "vertical-ellipsis": "dots-vertical",
    "warning": "alert-triangle", "window-button-win-close": "x",
    "window-button-win-maximize": "maximize", "window-button-win-minimize": "minus",
    "window-button-win-restore-down": "copy", "working-colors": "palette",
    "artboard": "artboard", "boolean-difference": "circles-relation",
    "boolean-divide": "circles-relation", "boolean-intersect": "circles-relation",
    "boolean-subtract-back": "square-minus", "boolean-subtract-front": "square-minus",
    "boolean-union": "circles-relation", "checkbox-checked": "square-check",
    "checkbox-unchecked": "square", "color-palette": "palette", "custom-color": "color-swatch",
    "credits": "users", "cut": "scissors", "deselect-all": "square-off",
    "eye-hidden": "eye-off", "eye-hide": "eye-off", "eye-show": "eye",
    "eye-visible": "eye", "eyedropper": "color-picker", "file-export": "file-export",
    "file-import": "file-import", "flip-horizontal": "flip-horizontal",
    "flip-vertical": "flip-vertical", "folder-open": "folder-open", "frame-all": "maximize",
    "frame-selected": "focus-centered", "gradient": "gradienter",
    "graph-view-closed": "binary-tree", "graph-view-open": "binary-tree-2",
    "heart": "heart", "history-redo": "arrow-forward-up", "history-undo": "arrow-back-up",
    "icons-grid": "layout-grid", "image": "photo", "layer": "layers-intersect",
    "magic-wand": "wand", "new-layer": "square-plus", "node": "affiliate",
    "padlock-locked": "lock", "padlock-unlocked": "lock-open", "paste": "clipboard",
    "path": "vector-bezier", "pin-active": "pin", "pin-inactive": "pinned-off",
    "playback-pause": "player-pause", "playback-play": "player-play",
    "playback-to-end": "player-skip-forward", "playback-to-start": "player-skip-back",
    "random": "dice", "reload": "reload", "reset": "restore", "resync": "arrows-transfer-up",
    "reverse": "arrows-reverse", "save": "device-floppy", "select-all": "select-all",
    "select-parent": "arrow-up", "settings": "settings", "small-dot": "point",
    "stack": "stack-2", "stack-bottom": "stack-pop", "stack-hollow": "stack-2",
    "stack-lower": "stack-pop", "stack-raise": "stack-push", "stack-reverse": "arrows-sort",
    "text": "typography", "tilt-reset": "rotate", "tilt": "angle",
    "transform": "transform", "transformation-grab": "arrows-move",
    "transformation-rotate": "rotate", "transformation-scale": "resize",
    "trash": "trash", "turn-negative-90": "rotate-2", "turn-positive-90": "rotate",
    "user-manual": "book", "volunteer": "heart-handshake", "website": "world",
    "zoom-1x": "zoom-reset", "zoom-2x": "zoom-in-area",
    "general-artboard-tool": "artboard", "general-eyedropper-tool": "color-picker",
    "general-fill-tool": "bucket", "general-gradient-tool": "gradienter",
    "general-navigate-tool": "hand-move", "general-select-tool": "pointer",
    "raster-brush-tool": "brush", "raster-clone-tool": "rubber-stamp",
    "raster-detail-tool": "zoom-in", "raster-heal-tool": "bandage",
    "raster-patch-tool": "patch", "raster-relight-tool": "sun",
    "vector-ellipse-tool": "oval", "vector-freehand-tool": "pencil",
    "vector-line-tool": "line", "vector-path-tool": "vector-bezier-2",
    "vector-pen-tool": "vector-bezier", "vector-polygon-tool": "polygon",
    "vector-rectangle-tool": "rectangle", "vector-spline-tool": "vector-spline",
    "vector-text-tool": "typography",
    "dot": "point", "gradient-spread-clear": "line-dashed",
    "gradient-spread-pad": "square", "gradient-spread-reflect": "arrows-move-horizontal",
    "gradient-spread-repeat": "repeat", "swap-horizontal": "arrows-exchange",
    "swap-vertical": "arrows-exchange-2", "render-mode-normal": "photo",
    "render-mode-outline": "square", "render-mode-pixels": "grid-dots",
    "render-mode-svg": "file-type-svg",
    "keyboard-arrow-down": "arrow-down", "keyboard-arrow-left": "arrow-left",
    "keyboard-arrow-right": "arrow-right", "keyboard-arrow-up": "arrow-up",
    "keyboard-backspace": "backspace", "keyboard-command": "command",
    "keyboard-control": "chevron-up", "keyboard-enter": "corner-down-left",
    "keyboard-option": "option", "keyboard-shift": "arrow-big-up",
    "keyboard-space": "space", "keyboard-tab": "arrow-bar-to-right",
    "align-bottom": "align-box-bottom-center", "align-horizontal-center": "align-box-center-middle",
    "align-top": "align-box-top-center", "align-vertical-center": "align-box-center-middle",
    "expand-fill-stroke": "maximize", "handle-visibility-all": "eye",
    "handle-visibility-frontier": "eye-dotted", "handle-visibility-selected": "focus-centered",
    "interpolation-blend": "gradienter", "interpolation-morph": "vector-bezier",
    "reverse-radial-gradient-to-left": "arrow-bar-to-left",
    "reverse-radial-gradient-to-right": "arrow-bar-to-right", "reverse": "arrows-exchange",
    "stroke-align-center": "square-dashed", "stroke-align-inside": "square-chevron-down",
    "stroke-align-outside": "square-chevron-up", "stroke-cap-butt": "line",
    "stroke-cap-round": "pill", "stroke-cap-square": "rectangle",
    "stroke-join-bevel": "angle", "stroke-join-miter": "line",
    "stroke-join-round": "circle", "stroke-order-above": "layers-intersect",
    "stroke-order-below": "layers-subtract", "text-align-center": "align-center",
    "text-align-left": "align-left", "text-align-right": "align-right",
    "text-align-spine-away": "text-direction-ltr", "text-align-spine-towards": "text-direction-rtl",
    "text-justify-all": "align-center", "text-justify-center": "align-center",
    "text-justify-left": "align-left", "text-justify-right": "align-right",
    "viewport-design-mode": "pencil", "viewport-guide-mode": "ruler-measure",
    "viewport-select-mode": "pointer", "working-colors-primary": "square",
    "working-colors-secondary": "square", "raster-patch-tool": "bandage",
    "mouse-hint-drag": "arrows-move", "mouse-hint-lmb-double": "click",
    "mouse-hint-lmb-drag": "hand-move", "mouse-hint-lmb": "click",
    "mouse-hint-mmb-drag": "hand-move", "mouse-hint-mmb": "mouse",
    "mouse-hint-none": "mouse", "mouse-hint-rmb-double": "click",
    "mouse-hint-rmb-drag": "hand-move", "mouse-hint-rmb": "mouse",
    "mouse-hint-scroll-down": "arrow-down", "mouse-hint-scroll-up": "arrow-up",
}
NODE_FAMILIES = (
    (("color", "palette", "blend", "channel"), "palette"),
    (("vector", "path", "anchor", "tangent", "curve"), "vector-bezier"),
    (("texture", "raster", "image", "pixel"), "photo"),
    (("scale", "resize"), "resize"),
    (("frame", "time", "delay", "duration"), "clock"),
    (("rotate", "rotation", "angle", "arc"), "rotate"),
    (("font", "text", "string", "char"), "typography"),
    (("boolean", "bool", "condition", "compare"), "logic-and"),
    (("math", "number", "integer", "float", "value"), "math-function"),
    (("point", "coordinate", "position"), "point"),
    (("group", "layer", "stack"), "stack-2"),
)


def from_tabler(path, size):
    svg = path.read_text(encoding="utf-8").strip()
    body = svg.split(">", 1)[1].removesuffix("</svg>")
    assert re.fullmatch(r"[\s\S]*</svg>", svg)
    assert not re.search(r"<(?:script|foreignObject)|\bon[a-z]+=", body, re.I)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 24 24">'
        '<g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'
        f"{body}</g></svg>\n"
    )


def label_icon(name, size):
    words = name.removeprefix("node-").split("-")
    label = html.escape((words[0][:2] if len(words) == 1 else words[0][0] + words[1][0]).upper())
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 24 24">'
        '<rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/>'
        f'<text x="12" y="15" font-family="sans-serif" font-size="8" font-weight="700" '
        f'text-anchor="middle" fill="currentColor">{label}</text></svg>\n'
    )


def lookup(name, outline):
    short = name.removeprefix("node-")
    candidates = [ALIASES.get(name, name), short]
    if name.startswith("node-"):
        candidates += [icon for words, icon in NODE_FAMILIES if any(word in short.split("-") for word in words)]
    for candidate in candidates:
        path = outline / f"{candidate}.svg"
        if not candidate.startswith("brand-") and path.is_file():
            return path
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frontend", type=Path)
    parser.add_argument("tabler", type=Path, help="Extracted @tabler/icons package")
    parser.add_argument("brand", type=Path, help="Utilibre SVG brand directory")
    args = parser.parse_args()
    icon_file = args.frontend / "src/icons.ts"
    originals = icon_file.read_text()
    references = ICON_IMPORT.findall(originals)
    if len(references) != 497:
        raise SystemExit(f"Unexpected Graphite icon manifest ({len(references)} imports)")
    source = args.tabler / "icons/outline"
    mark = (args.brand / "utilibre-icon-coral.svg").read_text()
    counts = collections.Counter()
    manifest = {}
    for symbol, relative in references:
        path = Path(relative)
        name = path.stem
        size = int(path.parent.name.split("x")[0]) if relative != "graphite-logotype.svg" else 24
        output = icon_file.parent / "utilibre-icons" / path
        output.parent.mkdir(parents=True, exist_ok=True)
        if symbol == "GraphiteLogo":
            svg, provenance = mark.replace('width="64" height="64"', 'width="16" height="16"'), "Utilibre brand"
        elif symbol == "GraphiteLogotype":
            svg, provenance = mark, "Utilibre brand"
        elif name.startswith("empty"):
            svg, provenance = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>\n', "Empty slot"
        elif item := lookup(name, source):
            svg, provenance = from_tabler(item, size), f"Tabler/{item.name}"
        else:
            svg, provenance = label_icon(name, size), "Utilibre label"
        output.write_text(svg, encoding="utf-8")
        counts[provenance.split("/")[0]] += 1
        manifest[symbol] = provenance
    icon_file.write_text(ICON_IMPORT.sub(r'import \1 from "./utilibre-icons/\2?raw";', originals))
    public = args.frontend / "public"
    (public / "licenses").mkdir(parents=True, exist_ok=True)
    shutil.copyfile(args.tabler / "LICENSE", public / "licenses/tabler-icons-MIT.txt")
    shutil.copyfile(args.brand / "utilibre-icon-coral.svg", public / "favicon.svg")
    (public / "licenses/icon-provenance.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(dict(counts))


if __name__ == "__main__":
    main()
