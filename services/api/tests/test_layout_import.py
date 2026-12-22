from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from fastapi.testclient import TestClient
import klayout.db as db

from main import app


class LayoutImportTests(TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.client = TestClient(app)
        self.layout = db.Layout()
        self.layout.dbu = 0.002
        self.metal = self.layout.layer(69, 20)
        self.via = self.layout.layer(68, 44)
        self.child = self.layout.create_cell("CHILD")
        self.child.shapes(self.metal).insert(db.Box(0, 0, 100, 30))
        self.child.shapes(self.metal).insert(db.Text("Pin", db.Trans()))
        self.top = self.layout.create_cell("TOP")
        self.top.insert(db.CellInstArray(
            self.child.cell_index(), db.Trans(db.Trans.R90, 500, 1000),
            db.Vector(250, 0), db.Vector(0, 0), 2, 1,
        ))
        self.top.shapes(self.via).insert(db.Path([db.Point(800, 200), db.Point(900, 200)], 10))

    def upload(self, extension, **query):
        path = Path(self.directory.name) / f"test.{extension}"
        self.layout.write(str(path))
        return self.client.post(
            "/api/v1/layouts/inspect", params={"filename": path.name, **query}, content=path.read_bytes(),
        )

    def test_gds_and_oasis_keep_units_datatypes_transformed_arrays_and_paths(self):
        for extension in ("gds", "oas"):
            with self.subTest(extension=extension):
                response = self.upload(extension)
                self.assertEqual(response.status_code, 200, response.text)
                view = response.json()
                self.assertEqual(view["cell"], "TOP")
                self.assertEqual(view["dbuUm"], 0.002)
                self.assertEqual(view["shapeCount"], 3)
                via, metal = view["layers"]
                self.assertEqual((via["layer"], via["datatype"]), (68, 44))
                self.assertEqual(via["shapes"][0]["bounds"], [800, 195, 900, 205])
                self.assertEqual((metal["layer"], metal["datatype"]), (69, 20))
                self.assertEqual(
                    sorted(shape["bounds"] for shape in metal["shapes"]),
                    [[470, 1000, 500, 1100], [720, 1000, 750, 1100]],
                )
                self.assertTrue(all(shape["sourceCell"] == "CHILD" for shape in metal["shapes"]))
                self.assertTrue(all(shape["areaDbu2"] == 3000 for shape in metal["shapes"]))
                self.assertEqual(response.headers["Cache-Control"], "no-store")

    def test_choose_top_cell_and_load_region(self):
        other = self.layout.create_cell("OTHER")
        other.shapes(self.metal).insert(db.Box(-100, -100, 100, 100))
        self.assertIsNone(self.upload("gds").json()["cell"])
        selected = self.upload("gds", cell="TOP", region=[460, 990, 520, 1110]).json()
        self.assertEqual(selected["cell"], "TOP")
        self.assertEqual(selected["shapeCount"], 1)
        self.assertEqual(selected["layers"][0]["shapes"][0]["bounds"], [470, 1000, 500, 1100])

    def test_bad_inputs_are_rejected(self):
        self.assertEqual(self.upload("gds", region=[100, 0, 50, 500]).status_code, 422)
        self.assertEqual(self.upload("gds", cell="MISSING").status_code, 422)
        response = self.client.post(
            "/api/v1/layouts/inspect", params={"filename": "broken.gds"}, content=b"invalid",
        )
        self.assertEqual(response.status_code, 422)
