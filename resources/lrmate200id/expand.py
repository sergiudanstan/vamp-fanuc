"""Expand the ROS-Industrial model into a relocatable URDF."""
import argparse
from pathlib import Path
import tempfile
import xml.etree.ElementTree as ET

import xacro


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fanuc_checkout", type=Path)
    args = parser.parse_args()
    packages = ("fanuc_lrmate200id_support", "fanuc_resources")
    target = Path(__file__).with_name("lrmate200id.urdf")
    with tempfile.TemporaryDirectory() as temporary:
        stage = Path(temporary)
        for package in packages:
            (stage / package / "urdf").mkdir(parents=True)
            for source in (args.fanuc_checkout / package / "urdf").glob("*.xacro"):
                data = source.read_text(encoding="utf-8")
                for name in packages:
                    data = data.replace(f"$(find {name})", (stage / name).as_posix())
                (stage / package / "urdf" / source.name).write_text(data, encoding="utf-8")
        document = xacro.process_file(str(stage / packages[0] / "urdf/lrmate200id.xacro"))

    robot = ET.fromstring(document.toxml())
    for mesh in robot.iter("mesh"):
        mesh.set("filename", mesh.attrib["filename"].replace(
            "package://fanuc_lrmate200id_support/meshes/lrmate200id/", "meshes/"
        ))
    ET.indent(robot, space="  ")
    ET.ElementTree(robot).write(target, encoding="utf-8", xml_declaration=True)


if __name__ == "__main__":
    main()
