from unittest import TestCase
from unittest.mock import patch
from fastapi import HTTPException
from routers.brief import Request, brief, reference


class BriefTests(TestCase):
    def test_local_reports(self):
        with patch("routers.brief.search", side_effect=AssertionError):
            for query in ["RP2040","ESP32-S3"]:
                report = brief(Request(mode="research",query=query))
                self.assertTrue(report["local"])
                for part in report["blocks"]:
                    self.assertTrue(report["notes"][part["evidence"][0]]["url"].startswith("https://"))

    def test_offline_path(self):
        with patch("routers.brief.local_worker",return_value=reference(True)), patch(
                "routers.brief.generate_json",side_effect=AssertionError):
            self.assertTrue(brief(Request(mode="design",query="camera",provider="qwen"))["blocks"])

    def test_rejects_invalid_links(self):
        for key in ["flow","evidence"]:
            data=reference(True)
            if key=="flow":
                data[key]=[0,100]
            else:
                data["blocks"][0][key]=[-1]
            with patch("routers.brief.is_gemini_available",return_value=True), patch(
                "routers.brief.search",return_value=data["notes"]), patch(
                "routers.brief.generate_json",return_value=data), self.assertRaises(HTTPException):
                brief(Request(mode="research",query="test chip"))

    def test_suggestions_use_selected_component_offline(self):
        from routers.brief import AdviceRequest, suggest
        report = reference(True)
        req = AdviceRequest(chip=report["name"],block=report["blocks"][1],
                            path=["CPU","SRAM"],mode="research",goal="power",provider="qwen")
        with patch("routers.brief.local_worker",return_value={
            "change":"Batch readings","tradeoff":"Latency","test":"Measure energy per reading"
        }) as worker, patch("routers.brief.generate_json",side_effect=AssertionError):
            self.assertEqual(suggest(req).tradeoff,"Latency")
            self.assertIn("CPU",worker.call_args.args[1]["context"])
            self.assertIn("power",worker.call_args.args[1]["context"])
