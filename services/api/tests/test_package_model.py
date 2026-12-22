from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app


SUBSTRATE = {
    "name": "Substrate", "kind": "solid", "material": "substrate", "x_mm": 0, "y_mm": 0,
    "z_mm": 0, "width_mm": 12, "depth_mm": 10, "thickness_mm": 0.8,
}
BALLS = {
    "name": "BGA", "kind": "bga", "material": "solder", "x_mm": 0, "y_mm": 0,
    "z_mm": -0.5, "width_mm": 12, "depth_mm": 10, "thickness_mm": 0.5,
    "rows": 4, "columns": 5, "pitch_mm": 1,
}
DIE = {
    **SUBSTRATE, "name": "Silicon die", "material": "silicon", "width_mm": 5,
    "depth_mm": 4, "thickness_mm": 0.25, "z_mm": 0.8,
}


class PackageModelTests(TestCase):
    def setUp(self):
        self.api = TestClient(app)

    def test_generate_and_edit_only_the_target_layer(self):
        package = {"name": "Layered BGA", "layers": [BALLS, SUBSTRATE, DIE]}
        with patch("routers.package_model.is_gemini_available", return_value=True):
            with patch("routers.package_model.generate_json", return_value=package):
                generated = self.api.post("/api/v1/package-models/draft", json={"prompt": "Generate BGA model"})
            self.assertEqual(generated.status_code, 200, generated.text)
            current = generated.json()
            with patch("routers.package_model.generate_json", return_value={**DIE, "thickness_mm": 0.32}):
                edited = self.api.post("/api/v1/package-models/draft", json={
                    "prompt": "Make die 0.32 mm thick", "current": current, "layer_index": 2, "operation": "edit",
                })
            self.assertEqual(edited.status_code, 200, edited.text)
            self.assertEqual(edited.json()["layers"][:2], current["layers"][:2])
            self.assertEqual(edited.json()["layers"][2]["thickness_mm"], 0.32)

    def test_build_rejects_bga_with_balls_outside_footprint(self):
        model = {"name": "Impossible grid", "layers": [{**BALLS, "columns": 13}]}
        with patch("routers.package_model.is_gemini_available", return_value=True):
            with patch("routers.package_model.generate_json", return_value=model):
                response = self.api.post("/api/v1/package-models/draft", json={"prompt": "Generate BGA model"})
        self.assertEqual(response.status_code, 502, response.text)
        self.assertIn("layers.0", response.json()["detail"])


class OfflinePackageTests(TestCase):
    def test_offline_does_not_contact_gemini(self):
        package = {"name": "Example", "layers": [SUBSTRATE, DIE]}
        with patch("routers.package_model.local_worker", return_value=package), patch(
            "routers.package_model.generate_json", side_effect=AssertionError
        ), patch("routers.package_model.is_gemini_available", return_value=False):
            result = TestClient(app).post("/api/v1/package-models/draft",
                json={"provider":"qwen","prompt":"Make a chip"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), package)

    def test_step_validates_grid(self):
        package = {"name":"invalid", "layers":[{**BALLS, "pitch_mm":0.1}]}
        self.assertEqual(TestClient(app).post("/api/v1/package-models/step",json=package).status_code,422)
