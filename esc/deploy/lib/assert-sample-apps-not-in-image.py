#!/usr/bin/env python3
"""Refuses a Dockerfile that could take upstream's sample apps into an image.

    esc/deploy/lib/assert-sample-apps-not-in-image.py <repo-root>

THE RULE: nothing under packages/twenty-apps is ever built into an image of this fork.
WHY: those apps are upstream's samples. Their lockfiles hold most of this repository's
dependency alerts, and those alerts may only be judged as "not running here" while this
holds. An image that takes the folder in has to raise the lockfiles first.

It reads COPY, ADD and `RUN --mount=type=bind` of every Dockerfile and refuses a source from
the build context that is the folder, lies in it, or contains it (`.`, `packages`, `pack*`).
A source it cannot read (a variable) is refused too: unknown is not "no".
NOT covered: files fetched by a RUN line, and contexts named in a compose or bake file.
"""
import fnmatch
import json
import os
import re
import shlex
import sys
from pathlib import Path, PurePosixPath

SAMPLES = ("packages", "twenty-apps")
SKIP_DIRS = {"node_modules", ".git"}


def dockerfiles(root):
    for folder, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        yield from (Path(folder, f) for f in files
                    if (f.startswith("Dockerfile") and not f.endswith(".dockerignore")) or f.endswith(".Dockerfile"))


def instructions(text):
    """(line number, instruction) with comments dropped and continued lines joined."""
    start, parts = 0, []
    for number, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("#") or (parts and not line.strip()):
            continue
        start = start if parts else number
        parts.append(line.rstrip().removesuffix("\\"))
        if not line.rstrip().endswith("\\"):
            yield start, " ".join(parts).strip()
            parts = []
    if parts:
        yield start, " ".join(parts).strip()


def copy_sources(rest):
    flags = re.match(r"(?:--\S+\s+)*", rest).group()
    if "--from=" in flags:
        return []
    rest = rest[len(flags):]
    words = json.loads(rest) if rest.startswith("[") else shlex.split(rest)
    return [w for w in words[:-1] if not w.startswith("<<")]


def bind_sources(rest):
    for mount in re.findall(r"--mount=(\S+)", rest):
        options = dict(o.partition("=")[::2] for o in mount.split(","))
        if options.get("type", "bind") == "bind" and "from" not in options:
            yield options.get("source", options.get("src", "."))


def reaches_samples(source):
    if re.match(r"(https?|git|ssh)://|git@", source):
        return False
    if "$" in source:
        return True
    parts = PurePosixPath(os.path.normpath("/" + source)).parts[1:]
    return all(fnmatch.fnmatchcase(name, pattern) for name, pattern in zip(SAMPLES, parts))


def findings(path):
    for number, line in instructions(path.read_text()):
        word, _, rest = line.partition(" ")
        word, rest = word.upper(), rest.strip()
        sources = copy_sources(rest) if word in ("COPY", "ADD") else bind_sources(rest) if word == "RUN" else []
        yield from (f"{path}:{number}: {word} takes in '{s}'" for s in sources if reaches_samples(s))


def main(root):
    files = sorted(dockerfiles(root))
    if not files:
        print(f"sample-apps: no Dockerfile found under {root}, so nothing was checked", file=sys.stderr)
        return 2
    bad = [f for path in files for f in findings(path)]
    if bad:
        print("sample-apps: packages/twenty-apps must never be built into an image:", *bad, sep="\n    ", file=sys.stderr)
        print("  Name the files and packages the image needs. See the rule at the top of this script.", file=sys.stderr)
        return 1
    print(f"sample-apps: none of {len(files)} Dockerfiles takes in packages/twenty-apps.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "."))
