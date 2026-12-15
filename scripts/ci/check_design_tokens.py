"""Ratchet raw colors and off-scale typography in frontend TypeScript.

Graph renderers have reviewed fixed WebGL/DOM palettes. The kit is a separate
architectural boundary: it must stay clean and cannot acquire baseline debt.
Regenerate after fixing debt: python scripts/ci/check_design_tokens.py --regen-baseline
Only literals are checked; computed expressions require normal code review.
"""

import argparse
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "frontend/src"
BASELINE = ROOT / "scripts/ci/design_token_baseline.json"
PALETTE_EXCEPTIONS = frozenset({
    "lib/mobiusPalette.ts",
    "lib/intelligenceGraph.ts",
    "components/MobiusGraphCanvas.tsx",
    "components/CustomerIntelligenceConstellation.tsx",
    "components/ConstellationCanvasFrame.tsx",
})
CLEAN_KIT = "frontend/src/components/kit.tsx"
COLOR = re.compile(
    r"(?<![\w#])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![\w])"
    r"|\b(?:rgba?|hsla?)\([^)]*\)",
    re.IGNORECASE,
)
TYPE = re.compile(
    r"(?<![\w-])(?P<property>fontSize|font-size|lineHeight|line-height)"
    r"[\"']?\s*:\s*(?:"
    r"(?P<quote>[\"'`])(?P<string>[^\"'`\n]*)[\"'`]"
    r"|(?P<number>-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|rem|%)?)(?![\w.])"
    r"|(?P<bare>var\(--(?:text|lh)-[\w-]+\)|inherit))"
)
SCALE_PX = {12, 14, 16, 20, 24, 32}
SCALE_REM = {.75, .875, 1, 1.25, 1.5, 2}


def on_scale(value: str, numeric: bool = False) -> bool:
    value = value.strip()
    if value in {"inherit", "100%"}:
        return True
    if re.fullmatch(r"var\(--(?:text|lh)-[\w-]+\)", value):
        return True
    match = re.fullmatch(r"(\d+(?:\.\d+)?|\.\d+)(px|rem)?", value)
    if not match:
        return False
    number, unit = float(match[1]), match[2]
    if unit == "rem":
        return number in SCALE_REM
    return (unit == "px" or numeric) and number in SCALE_PX


def violations(source: str) -> list[str]:
    entries = []
    for match in COLOR.finditer(source):
        line = source.count("\n", 0, match.start()) + 1
        entries.append(f"{line}:raw color {match[0]}")
    for match in TYPE.finditer(source):
        value = match["string"] if match["quote"] else (match["number"] or match["bare"])
        # Interpolated templates are expressions, not literals.
        if "${" in value or on_scale(value, numeric=not match["quote"]):
            continue
        line = source.count("\n", 0, match.start()) + 1
        entries.append(f"{line}:off-scale {match['property']} {value}")
    return sorted(entries)


def scan() -> dict[str, list[str]]:
    result = {}
    for directory in ("components", "pages", "lib"):
        root = SOURCE / directory
        if not root.is_dir():
            raise ValueError(f"Missing source directory: {root.relative_to(ROOT)}")
        for path in sorted(root.rglob("*")):
            if path.suffix not in {".ts", ".tsx"}:
                continue
            if path.relative_to(SOURCE).as_posix() in PALETTE_EXCEPTIONS:
                continue
            entries = violations(path.read_text(encoding="utf-8"))
            if entries:
                result[path.relative_to(ROOT).as_posix()] = entries
    return dict(sorted(result.items()))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--regen-baseline", action="store_true")
    args = parser.parse_args()
    try:
        current = scan()
        if CLEAN_KIT in current:
            print("FAIL: kit.tsx must stay token-only; it cannot be baselined.")
            for entry in current[CLEAN_KIT]:
                print(f"  {CLEAN_KIT}:{entry}")
            return 1
        if args.regen_baseline:
            BASELINE.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")
            print(f"Wrote baseline: {sum(map(len, current.values()))} entries in {len(current)} files")
            return 0
        baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
        if not isinstance(baseline, dict) or any(
            not isinstance(key, str) or not isinstance(entries, list)
            or any(not isinstance(entry, str) for entry in entries)
            for key, entries in baseline.items()
        ):
            raise ValueError("Baseline must map file paths to lists of line:reason strings")
    except (OSError, ValueError) as error:
        print(f"FAIL: {error}")
        print("Generate the reviewed baseline with --regen-baseline.")
        return 1

    failed = False
    for path in sorted(current.keys() | baseline.keys()):
        # Lists preserve multiple identical occurrences on a single line.
        actual = Counter(current.get(path, []))
        expected = Counter(baseline.get(path, []))
        for label, entries in (("NEW debt", actual - expected),
                               ("STALE baseline", expected - actual)):
            for entry in sorted(entries.elements()):
                print(f"{label}: {path}:{entry}")
                failed = True
    if failed:
        print("FAIL: replace new literals with theme tokens; regenerate the baseline after fixing debt.")
        print("Review baseline changes; do not regenerate merely to accept new debt.")
        return 1
    print(f"PASS: design-token baseline matches ({sum(map(len, current.values()))} entries in {len(current)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
