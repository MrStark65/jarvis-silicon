"""Run with services/api/.venv-lab/bin/python -m unittest discover -s tests."""
import tempfile
import unittest
from pathlib import Path
from scripts.device_solids import check


def block(x, shape="box"):
    return {"copies":1,"pieces":[{"shape":shape,"center":[x,0,0],"size":[2,2,2],"rotation":[0,0,0]}]}


class DeviceSolids(unittest.TestCase):
    def test_volume_scales_cubically(self):
        for scale in (1,2):
            result=check({"scale":scale,"blocks":[block(0),block(1)]},None)
            self.assertAlmostEqual(result["conflicts"][0][2],4*scale**3)

    def test_contact_not_interference(self):
        result=check({"scale":1,"blocks":[block(0),block(2)]},None)
        self.assertEqual(result["conflicts"],[])

    def test_incomplete_step_is_never_written(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"model.step"
            result=check({"scale":1,"blocks":[block(0),block(2,"blade"),dict(block(1),asset=True)]},str(path))
            self.assertEqual(result["skipped"],[[1,0],[2,0]])
            self.assertFalse(path.exists())
