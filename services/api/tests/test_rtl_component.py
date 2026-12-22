from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app
from services.rtl_component import render_counter


class CounterTests(TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.spec = {"width": 5, "direction": "up", "overflow": "wrap", "reset_value": 11}

    def test_model_contract_is_validated(self):
        with patch("routers.components.is_gemini_available", return_value=True):
            with patch("routers.components.generate_json", return_value=self.spec):
                response = self.client.post(
                    "/api/v1/components/counter/draft", json={"requirements": "five bit counter"},
                )
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json(), self.spec)
            with patch("routers.components.generate_json", return_value={**self.spec, "reset_value": 80}):
                response = self.client.post(
                    "/api/v1/components/counter/draft", json={"requirements": "invalid reset"},
                )
                self.assertEqual(response.status_code, 502, response.text)

    def test_invalid_manual_reset_is_rejected(self):
        response = self.client.post("/api/v1/components/counter/build", json={**self.spec, "reset_value": 80})
        self.assertEqual(response.status_code, 422, response.text)

    def test_sat_check_rejects_wrong_step(self):
        def broken_counter(spec):
            return render_counter(spec).replace("count +", "count -")

        with patch("services.rtl_component.render_counter", side_effect=broken_counter):
            response = self.client.post("/api/v1/components/counter/build", json=self.spec)

        self.assertEqual(response.status_code, 422, response.text)
        self.assertIn("proof did fail", response.json()["detail"])
