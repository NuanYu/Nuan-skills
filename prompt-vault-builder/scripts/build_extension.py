#!/usr/bin/env python3
"""
build_extension.py — Turn a JSON list of prompts into a personalized copy of
the "Prompt 百宝箱" browser extension, ready to load into Chrome/Edge.

Usage:
    python3 build_extension.py \\
        --prompts /path/to/prompts.json \\
        --output /path/to/output_dir \\
        [--name "我的 Prompt 百宝箱"] \\
        [--description "我的常用 Prompt 库"]

Input JSON schema (a plain list, no wrapper object needed):
    [
      {
        "title": "标题",
        "category": "分类名",
        "tags": ["标签1", "标签2"],
        "content": "Prompt 正文，可包含 {{变量名}} 占位符"
      },
      ...
    ]

`tags` is optional (defaults to []). `category` defaults to "未分类" if
missing. `title` and `content` are required for every prompt.

What this script does:
1. Copies the bundled extension-template/ directory to --output.
2. Serializes the prompts into a JS array literal and splices it into
   background/background.js between the PROMPT_VAULT_BUILDER markers.
3. Optionally overrides the extension's display name/description in
   manifest.json.
4. Zips the resulting folder next to --output (same name + .zip) so it's
   easy to hand to the user as a single downloadable file.

The script does not touch the extension's behavior/logic — only the seed
prompt data and, optionally, the display name shown in the browser's
extensions page.
"""

import argparse
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
TEMPLATE_DIR = SCRIPT_DIR.parent / "assets" / "extension-template"

START_MARKER = "/* PROMPT_VAULT_BUILDER:START */"
END_MARKER = "/* PROMPT_VAULT_BUILDER:END */"


def js_string(value):
    """Serialize a Python string as a JS string literal (double-quoted, JSON-safe)."""
    return json.dumps(value, ensure_ascii=False)


def prompt_to_js_object(p, indent="  "):
    title = js_string(p.get("title", "未命名 Prompt"))
    category = js_string(p.get("category") or "未分类")
    tags = p.get("tags") or []
    tags_js = "[" + ", ".join(js_string(t) for t in tags) + "]"
    # Use a template literal for content so multi-line prompts with embedded
    # double quotes don't need escaping; only backticks/${ need escaping.
    content = p.get("content", "")
    content_escaped = content.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")
    lines = [
        indent + "{",
        indent + "  title: " + title + ",",
        indent + "  category: " + category + ",",
        indent + "  tags: " + tags_js + ",",
        indent + "  content: `" + content_escaped + "`,",
        indent + "},",
    ]
    return "\n".join(lines)


def build_sample_prompts_block(prompts):
    if not prompts:
        return ""
    by_category = {}
    order = []
    for p in prompts:
        cat = p.get("category") or "未分类"
        if cat not in by_category:
            by_category[cat] = []
            order.append(cat)
        by_category[cat].append(p)

    chunks = []
    for cat in order:
        chunks.append("  // ────────── " + cat + " ──────────")
        for p in by_category[cat]:
            chunks.append(prompt_to_js_object(p))
    return "\n".join(chunks)


def inject_prompts(background_js_path, prompts):
    text = background_js_path.read_text(encoding="utf-8")
    if START_MARKER not in text or END_MARKER not in text:
        raise RuntimeError(
            "background.js is missing the PROMPT_VAULT_BUILDER markers — "
            "the template may have been modified. Cannot inject prompts safely."
        )
    pattern = re.compile(
        re.escape(START_MARKER) + r".*?" + re.escape(END_MARKER),
        re.DOTALL,
    )
    replacement = START_MARKER + "\n" + build_sample_prompts_block(prompts) + "\n  " + END_MARKER
    new_text = pattern.sub(lambda _m: replacement, text, count=1)
    background_js_path.write_text(new_text, encoding="utf-8")


def patch_manifest(manifest_path, name=None, description=None):
    if not name and not description:
        return
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    if name:
        data["name"] = name
        if "action" in data:
            data["action"]["default_title"] = name + "（点击打开 · 右键→选项 管理）"
    if description:
        data["description"] = description
    manifest_path.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def load_prompts(prompts_path):
    data = json.loads(Path(prompts_path).read_text(encoding="utf-8"))
    if isinstance(data, dict) and "prompts" in data:
        data = data["prompts"]
    if not isinstance(data, list):
        raise ValueError("prompts JSON must be a list of prompt objects (or {'prompts': [...]})")
    cleaned = []
    for i, p in enumerate(data):
        if "title" not in p or "content" not in p:
            raise ValueError(f"prompt #{i} is missing required field 'title' or 'content': {p}")
        cleaned.append(
            {
                "title": p["title"],
                "category": p.get("category") or "未分类",
                "tags": p.get("tags") or [],
                "content": p["content"],
            }
        )
    return cleaned


def zip_dir(src_dir, zip_path):
    src_dir = Path(src_dir)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in src_dir.rglob("*"):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(src_dir.parent))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--prompts", required=True, help="Path to prompts JSON file")
    parser.add_argument("--output", required=True, help="Output directory for the generated extension (will be created)")
    parser.add_argument("--name", default=None, help="Override the extension display name")
    parser.add_argument("--description", default=None, help="Override the extension description")
    args = parser.parse_args()

    output_dir = Path(args.output)
    if output_dir.exists():
        print(f"Error: output directory already exists: {output_dir}", file=sys.stderr)
        sys.exit(1)
    if not TEMPLATE_DIR.exists():
        print(f"Error: template not found at {TEMPLATE_DIR}", file=sys.stderr)
        sys.exit(1)

    prompts = load_prompts(args.prompts)
    print(f"Loaded {len(prompts)} prompts from {args.prompts}")

    shutil.copytree(TEMPLATE_DIR, output_dir)
    inject_prompts(output_dir / "background" / "background.js", prompts)
    patch_manifest(output_dir / "manifest.json", args.name, args.description)

    zip_path = output_dir.with_suffix(".zip")
    zip_dir(output_dir, zip_path)

    categories = sorted({p["category"] for p in prompts})
    print(f"Built extension at: {output_dir}")
    print(f"Zipped to:          {zip_path}")
    print(f"Categories ({len(categories)}): {', '.join(categories)}")


if __name__ == "__main__":
    main()
