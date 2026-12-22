"""Run from the repository root with services/api/.venv/bin/python tests/api_part_review.py."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"services/api"))
from fastapi import HTTPException
from routers import device


class PartReview(unittest.TestCase):
    def setUp(self):
        self.request=device.CompletionRequest(
            query="A housing with a microphone",provider="qwen",
            inventory=[dict(name="Housing",size=[10,12,3])])
        self.proposal=dict(needed=True,mount=0,face="front",
            part=dict(name="Microphone",role="Audio",inputs="",outputs="",copies=1,
                      pieces=[dict(shape="cylinder",finish="steel",center=[0,0,0],
                                   size=[1,1,1],rotation=[0,0,0])]))

    def test_unknown_mount_rejected(self):
        with patch.object(device,"local_worker",return_value=dict(self.proposal,mount=7)):
            with self.assertRaises(HTTPException) as error:
                device.suggest_part(self.request)
            self.assertEqual(error.exception.status_code,502)

    def test_existing_label_skips_generation(self):
        self.request.requested=" housing "
        with patch.object(device,"local_worker") as worker:
            with self.assertRaises(HTTPException) as error:
                device.suggest_part(self.request)
            self.assertEqual(error.exception.status_code,409)
            worker.assert_not_called()

    def test_requested_name_is_enforced(self):
        self.request.requested="USB port"
        with patch.object(device,"local_worker",return_value=self.proposal):
            with self.assertRaises(HTTPException):
                device.suggest_part(self.request)

    def test_no_proposal(self):
        with patch.object(device,"local_worker",return_value={"needed":False}):
            self.assertEqual(device.suggest_part(self.request),{"needed":False})

    def test_valid_geometry(self):
        with patch.object(device,"local_worker",return_value=self.proposal):
            result=device.suggest_part(self.request)
            self.assertEqual(result["part"]["name"],"Microphone")


if __name__=="__main__":
    unittest.main()
