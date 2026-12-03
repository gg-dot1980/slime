"""Exercise the isolated ledger and score path without opening a game or browser."""
from pathlib import Path
import importlib.util
import json
import unittest
from types import SimpleNamespace

here = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("grow79_run", here / "run.py")
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class FakeRoute:
    def __init__(self, origin, frame, path, body):
        self.request = SimpleNamespace(url=origin + path, frame=frame, method="POST", post_data=json.dumps(body))
        self.result = None

    def fulfill(self, status=200, json=None):
        self.result = status, json


class NativeScoreTests(unittest.TestCase):
    def setUp(self):
        self.origin = "http://127.0.0.1:42200"
        self.frame = SimpleNamespace(url=self.origin + "/v2.22")
        self.sink = runner.NativeReceipt(self.origin, "v2.22")
        self.sink.frame = self.frame
        self.starts = []
        self.sink.on_start = lambda: self.starts.append(self.sink.fingerprint())

    def post(self, path, body, frame=None):
        route = FakeRoute(self.origin, self.frame if frame is None else frame, path, body)
        self.sink.route(route)
        return route.result

    def start(self):
        code, result = self.post("/api/runs", {"version":"v2.22"})
        self.assertEqual(code,200)
        self.assertEqual(self.starts,[self.sink.fingerprint()])
        return result["run"]

    def test_unique_native_start(self):
        token = self.start()
        self.assertNotEqual(token,self.sink.fingerprint())
        code, _ = self.post("/api/runs", {"version":"v2.22"})
        self.assertEqual(code,409)
        self.assertTrue(self.sink.conflict)
        self.assertEqual(len(self.starts),1)

    def test_wrong_frame(self):
        other = SimpleNamespace(url=self.origin + "/candidate")
        self.assertEqual(self.post("/api/runs",{"version":"v2.22"},other)[0],403)
        self.assertEqual(self.starts,[])

    def test_wrong_version(self):
        self.assertEqual(self.post("/api/runs",{"version":"v2.13"})[0],409)

    def test_wrong_run(self):
        self.start()
        self.assertEqual(self.post("/api/scores",{"run":"other","size":200,"seconds":150})[0],409)
        self.assertIsNone(self.sink.score)

    def test_subsecond_and_duplicates(self):
        token=self.start()
        data={"run":token,"size":200.215,"seconds":150.016,"eaten":58}
        self.assertEqual(self.post("/api/scores",data)[0],200)
        self.assertEqual(self.sink.score,{"seconds":150.016,"size":200.215,"edition":"v2.22",
                                        "runIdSha256":self.sink.fingerprint(),"scoreCount":1})
        self.assertEqual(self.post("/api/scores",data)[0],200)
        self.assertFalse(self.sink.conflict)
        self.assertEqual(self.post("/api/scores",{**data,"seconds":150.017})[0],409)
        self.assertTrue(self.sink.conflict)

    def test_no_native_post_without_token(self):
        self.assertEqual(self.post("/api/scores",{"run":None,"size":200,"seconds":148})[0],409)

    def test_fractional_at_limit(self):
        token=self.start()
        self.assertEqual(self.post("/api/scores",{"run":token,"size":200,"seconds":150.000})[0],200)
        self.assertEqual(self.sink.score["seconds"],150.0)

    def test_non_numeric_seconds(self):
        token=self.start()
        self.assertEqual(self.post("/api/scores",{"run":token,"size":200,"seconds":"150"})[0],409)


if __name__ == "__main__":
    unittest.main()
