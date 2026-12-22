"""Read mask geometry in a short-lived worker process."""

import argparse
import json
import math
import sys

import klayout.db as db

MAX_SHAPES = 8_000
MAX_VERTICES = 120_000
MAX_TOP_CELLS = 2_000
MAX_NAME = 256


def coordinates(points):
    return [[p.x, p.y] for p in points]


def box_coordinates(box):
    return [box.left, box.bottom, box.right, box.top]


def read_layout(path, cell_name=None, region=None):
    layout = db.Layout()
    try:
        layout.read(path)
    except RuntimeError as error:
        raise ValueError("KLayout could not read this layout file.") from error

    if not math.isfinite(layout.dbu) or layout.dbu <= 0:
        raise ValueError("The layout has an invalid database unit.")

    top_cells = sorted(layout.top_cells(), key=lambda cell: cell.name)
    if not top_cells:
        raise ValueError("The file has no top-level cells.")
    if len(top_cells) > MAX_TOP_CELLS or any(len(cell.name) > MAX_NAME for cell in top_cells):
        raise ValueError("Export the desired top cell as a smaller layout before importing.")

    result = {
        "dbuUm": layout.dbu,
        "topCells": [{"name": cell.name, "bounds": box_coordinates(cell.bbox())} for cell in top_cells],
        "cell": None,
        "region": region,
        "layers": [],
        "shapeCount": 0,
        "regionRequired": False,
    }
    if cell_name is None and len(top_cells) > 1:
        return result

    cell = next((cell for cell in top_cells if cell.name == cell_name), None) if cell_name else top_cells[0]
    if cell is None:
        raise ValueError("Select a top-level cell from this layout.")

    result["cell"] = cell.name
    layer_ids = sorted(layout.layer_indexes(), key=lambda index: (
        layout.get_info(index).layer, layout.get_info(index).datatype, index,
    ))
    roi = db.Box(*region) if region else None
    shape_count = 0
    vertex_count = 0
    layers = []

    for index in layer_ids:
        info = layout.get_info(index)
        shapes = []
        iterator = cell.begin_shapes_rec_touching(index, roi) if roi else cell.begin_shapes_rec(index)
        while not iterator.at_end():
            source = iterator.shape().polygon
            if source is not None:
                polygon = source.transformed(iterator.itrans())
                area = polygon.area2() / 2
                if area > 0:
                    hull = coordinates(polygon.each_point_hull())
                    holes = [coordinates(polygon.each_point_hole(i)) for i in range(polygon.holes())]
                    shape_count += 1
                    vertex_count += len(hull) + sum(map(len, holes))
                    if shape_count > MAX_SHAPES or vertex_count > MAX_VERTICES:
                        result["regionRequired"] = True
                        return result
                    shapes.append({
                        "id": shape_count,
                        "sourceCell": iterator.cell().name[:MAX_NAME],
                        "bounds": box_coordinates(polygon.bbox()),
                        "areaDbu2": area,
                        "hull": hull,
                        "holes": holes,
                    })
            iterator.next()
        if shapes:
            layers.append({
                "key": str(index),
                "layer": info.layer,
                "datatype": info.datatype,
                "name": info.name[:MAX_NAME],
                "shapes": shapes,
            })

    result.update(layers=layers, shapeCount=shape_count)
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("file")
    parser.add_argument("--cell")
    parser.add_argument("--region", nargs=4, type=int)
    args = parser.parse_args()
    # Keep native parser allocations bounded on Linux worker hosts.
    if sys.platform == "linux":
        import resource
        memory_limit = 1024 * 1024 * 1024
        _, hard = resource.getrlimit(resource.RLIMIT_AS)
        if hard != resource.RLIM_INFINITY:
            memory_limit = min(memory_limit, hard)
        resource.setrlimit(resource.RLIMIT_AS, (memory_limit, hard))

    try:
        response = {"layout": read_layout(args.file, args.cell, args.region)}
    except ValueError as error:
        response = {"error": str(error)}
    print(json.dumps(response, ensure_ascii=True, allow_nan=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
