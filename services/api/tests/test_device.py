from unittest import TestCase
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app


def sample():
    piece=dict(shape="tube",finish="steel",size=[1,3,1],rotation=[0,0,90],center=[2,0,1])
    block=dict(name="barrel",role="holds lens",inputs="light",outputs="image",copies=2,pieces=[piece])
    return dict(name="Binoculars",overview="Optical system",limits="Concept",blocks=[block],flow=[0])


class TestDevice(TestCase):
    def request(self,data):
        with patch("routers.device.local_worker",return_value=data),patch("routers.device.generate_json",side_effect=AssertionError):
            return TestClient(app).post("/api/v1/chips/device",json={"query":"binoculars","provider":"qwen"})

    def test_unlisted_device(self):
        response=self.request(sample())
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()["blocks"][0]["copies"],2)

    def test_invalid(self):
        for prop,value in [("size",[1,0,1]),("shape","script"),("center",[0,0,5000]),("rotation",[0,0])]:
            data=sample()
            data["blocks"][0]["pieces"][0][prop]=value
            self.assertEqual(self.request(data).status_code,502)
        data=sample()
        data["flow"]=[9]
        self.assertEqual(self.request(data).json()["flow"],[0])

    def test_embedded_rotors(self):
        data=sample()
        data["blocks"]=[]
        for name,copies in [("Frame",1),("Motor",4),("Propeller",4),("Camera",1)]:
            b=sample()["blocks"][0]
            b.update(name=name,copies=copies)
            b["pieces"][0].update(center=[0,0,0],size=[10,10,10],rotation=[0,0,0])
            data["blocks"].append(b)
        blocks={b["name"]:b for b in self.request(data).json()["blocks"]}
        self.assertEqual(blocks["Motor"]["origin"],"Adjusted by fit rules")
        self.assertEqual(blocks["Landing feet"]["copies"],4)
        self.assertEqual(blocks["Battery"]["origin"],"Added by fit rules")
