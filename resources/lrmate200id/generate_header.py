"""Run a built Cricket fkcc_gen against the checked-in FANUC model."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cricket_checkout", type=Path)
    parser.add_argument("fkcc_gen", type=Path)
    args = parser.parse_args()
    resource = Path(__file__).resolve().parent
    template_root = args.cricket_checkout.resolve() / "resources"
    config = json.loads((resource / "cricket.json").read_text(encoding="utf-8"))
    for name in ("urdf", "srdf"):
        config[name] = str(resource / config[name])
    config["template"] = str(template_root / config["template"])
    for template in config["subtemplates"]:
        template["template"] = str(template_root / template["template"])
    header = resource.parents[1] / "src/impl/vamp/robots/lrmate200id.hh"
    with tempfile.TemporaryDirectory() as directory:
        config_path = Path(directory) / "lrmate200id.json"
        config_path.write_text(json.dumps(config), encoding="utf-8")
        subprocess.run(
            [str(args.fkcc_gen.resolve()), str(config_path), "-t", str(header),
             "-o", str(Path(directory) / "trace.json")],
            check=True,
        )
    lines = header.read_text(encoding="utf-8").splitlines()
    for i, line in enumerate(lines):
        if line.startswith("// Reproduce with fkcc_gen "):
            lines[i] = "// Regenerate with resources/lrmate200id/generate_header.py (see docs/fanuc.md)."
    header.write_text("\n".join(line.rstrip() for line in lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
