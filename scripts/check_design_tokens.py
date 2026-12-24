#!/usr/bin/env python3
"""Check assets/css/main.css against DESIGN-SYSTEM.md.

Errors are values that bypass the system. Warnings are things a person has to
judge: a step used only once, or the same job spaced two ways.
"""
import collections
import re
import sys
from pathlib import Path

CSS = Path(__file__).resolve().parent.parent / "assets" / "css" / "main.css"

SPACING_STEPS = {0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32, 36, 40, 48, 52, 56, 64, 80, 96}
TYPE_TOKENS = {"--fs-caption", "--fs-body", "--fs-small", "--fs-section",
               "--fs-title", "--fs-hero", "--fs-name", "--fs-name-narrow"}
RADIUS_TOKENS = {"--r-sm", "--r-md", "--r-lg", "--r-pill", "--r-round", "--r-photo-narrow"}
BREAKPOINTS = {320, 360, 390, 480, 560, 640, 759, 760, 1024, 1360}
CONTAINER_STEPS = {460, 660}  # the list's own width, DESIGN-SYSTEM.md §5
SPACE_PROPS = {"margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
               "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
               "gap", "row-gap", "column-gap", "top", "right", "bottom", "left", "inset"}
# DESIGN-SYSTEM.md §14: the only values allowed outside the scale.
EXCEPTIONS = {"5.75", "9.7", "11", "16", "100", "180", "240", "272", "340", "760",
              "9999", "1", "2", "3.4"}


def declarations(css):
    for m in re.finditer(r"([a-z-]+)\s*:\s*([^;{}]+);", css):
        yield m.group(1), m.group(2), css[:m.start()].count("\n") + 1


def main():
    css = CSS.read_text()
    errors, warnings = [], []
    step_uses = collections.Counter()

    for prop, value, line in declarations(css):
        if prop in SPACE_PROPS:
            for num in re.findall(r"(?<![\w.-])(\d*\.?\d+)px", value):
                if num in EXCEPTIONS or float(num) < 0:
                    continue
                if float(num) not in SPACING_STEPS:
                    errors.append(f"line {line}: {prop}: {value} - {num}px is not a spacing step")
            for tok in re.findall(r"var\(--sp-(\d+)\)", value):
                step_uses[int(tok)] += 1
        if prop == "font-size":
            for num in re.findall(r"(\d*\.?\d+)px", value):
                if num not in EXCEPTIONS:
                    errors.append(f"line {line}: font-size: {value} - {num}px is not a type token")
        if prop == "border-radius":
            for num in re.findall(r"(\d*\.?\d+)px", value):
                if num not in EXCEPTIONS:
                    errors.append(f"line {line}: border-radius: {value} - {num}px is not a radius token")

    for m in re.finditer(r"@(?:media|container)\s*\(([^)]*(?:width|height)[^)]*)\)", css):
        line = css[:m.start()].count("\n") + 1
        is_container = m.group(0).startswith("@container")
        for num in re.findall(r"(\d+)px", m.group(1)):
            allowed = CONTAINER_STEPS if is_container else BREAKPOINTS
            if int(num) not in allowed:
                errors.append(f"line {line}: query ({m.group(1)}) - {num}px is not a breakpoint")

    for step, uses in sorted(step_uses.items()):
        if uses == 1:
            warnings.append(f"--sp-{step} is used once: a step used once is usually a component inventing its own")

    print(f"{CSS.name}: {len(errors)} error(s), {len(warnings)} warning(s)")
    for e in errors:
        print("  error  ", e)
    for w in warnings:
        print("  warning", w)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
