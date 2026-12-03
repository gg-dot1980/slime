"""Offline score, navigation and native start-gate receipt checks. No browser."""
import hashlib
import json
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import Mock, patch

HERE = Path(__file__).resolve().parent
if not (HERE / "mobile_ledger.py").is_file():
    sys.path.insert(0, str(HERE.parents[1] / "public"))
sys.path.insert(0, str(HERE))
import run


class Receipts(unittest.TestCase):
    def test_cutoff_score_arriving_during_release(self):
        edition = "v2.22"
        gate = {"accepted": 1, "blocked": 0}
        ready = dict(edition=edition, url="test", strategy="grow-test", serial=2)
        view = dict(ready, startGate=gate, paused=False, ending=False, result=False,
                    overlay=False, remaining="02:29", size=179, active=True)
        for late_score in (False, True):
            with self.subTest(late_score=late_score):
                page = Mock()
                page.locator.return_value.element_handle.return_value.content_frame.return_value.url = run.ORIGIN + "/" + edition
                page.evaluate.side_effect = [dict(active=True, hidden=True, gate=gate, serial=2), view]
                sink = run.NativeScoreSink(edition)
                def release(*args, **kwargs):
                    if late_score:
                        sink.score = {"seconds": 150.0273, "size": 178.72}
                        sink.receipt = dict(sink.score, edition=edition, frameUrl=run.ORIGIN + "/" + edition)
                    return dict(releaseVerified=True,touch={})
                with patch.object(run, "append") as journal, patch.object(run,"stop",side_effect=release), \
                     patch.object(run,"check_view"), patch.object(run,"controls_verified",return_value=True):
                    if late_score:
                        with self.assertRaisesRegex(RuntimeError, "Attempt retained"):
                            run.attempt(None, 8, page, Mock(), ready, sink)
                    else:
                        run.attempt(None, 8, page, Mock(), ready, sink)
                    self.assertEqual([entry.args[2] for entry in journal.call_args_list],
                                     ["start-intent","native-start","result"])
                    result = journal.call_args.args[3]
                    self.assertEqual(result["outcome"], "unknown" if late_score else "deadline")
                    self.assertEqual(result["lastVisible"],view)
                    self.assertEqual(result["gameSeconds"],150)
                    self.assertEqual(result["scoreReceipt"],sink.receipt)
                    self.assertEqual(result["nativeScore"],sink.score)

    def test_native_score_only_for_bound_run_and_frame(self):
        ids = set()
        for edition in ("v2.13", "v2.22"):
            sink = run.NativeScoreSink(edition)
            frame = NS(url=run.ORIGIN + "/" + edition)
            sink.frame = frame
            def post(path, body, source=frame):
                return sink.post(NS(frame=source, post_data=json.dumps(body)), path)
            token = post("/api/runs", {"version": edition})["run"]
            body = {"run": token, "seconds": 150.0000001, "size": 200}
            self.assertIsNone(post("/api/scores", dict(body, run="unrelated")))
            self.assertIsNone(post("/api/scores", body, object()))
            self.assertIsNone(sink.receipt)
            self.assertEqual(post("/api/scores", body), {})
            self.assertEqual(post("/api/scores", body), {})
            self.assertTrue(sink.receipt == {"runIdSha256": hashlib.sha256(token.encode()).hexdigest(),
                                            "edition": edition, "frameUrl": frame.url,
                                            "seconds": body["seconds"], "size": 200})
            self.assertNotIn(token, json.dumps(sink.receipt))
            self.assertIsNone(post("/api/scores", dict(body, seconds=150)))
            self.assertTrue(sink.conflict)
            ids.add(sink.receipt["runIdSha256"])
        self.assertEqual(len(ids), 2)

    def test_post_stop_gate_is_returned_and_verified(self):
        for blocked in (0, 1):
            page, touch = Mock(), Mock()
            gate = {"accepted": 1, "blocked": blocked}
            page.evaluate.side_effect = [{"active": False, "held": []}, gate]
            receiver = dict(serial=3, active=[], unexpectedKeys=0, blockedKeyboardEvents=0, untrustedPointers=0)
            touch.summary.return_value = dict(receiver=receiver, activeContacts=[])
            result = run.stop(page, touch, cancel=False, serial=3)
            self.assertEqual(result["postStopGate"], gate)
            self.assertIs(result["releaseVerified"], blocked == 0)

    def test_navigation_receipt_uses_actual_response_bytes(self):
        edition = "v2.13"
        candidate, original = b"candidate", b"original"
        pin, token = run.sha(candidate), "b" * 32
        url = f"{run.ORIGIN}/lab/candidate/{pin}?lab=mobile&load={token}"
        game_url = run.ORIGIN + "/" + edition
        for served in (original, b"altered"):
            browser, page = Mock(), Mock()
            ctx = browser.new_context.return_value
            ctx.new_page.return_value = page
            page.locator.return_value.input_value.return_value = "/" + edition
            def respond(_name, handler):
                for loc, content in ((url, candidate), (game_url, served)):
                    handler(NS(request=NS(is_navigation_request=lambda: True), url=loc, status=200,
                               body=lambda data=content: data))
            page.on.side_effect = respond
            page.evaluate.return_value = dict(active=False, held=[], edition=edition, result=False, overlay=True,
                                              button="開始遊戲", remaining="05:00", startGate=dict(accepted=0, blocked=0))
            with patch.object(run, "uuid4", return_value=NS(hex=token)), patch.object(run, "check_view"), patch("touch.TouchAdapter"):
                with self.subTest(served=served):
                    if served != original:
                        with self.assertRaisesRegex(ValueError, "navigation bytes"):
                            with run.prepared(browser, candidate, {edition: original}, pin, edition, "grow-74"):
                                self.fail("modified game reached prepared state")
                    else:
                        with run.prepared(browser, candidate, {edition: original}, pin, edition, "grow-74") as (_, _, ready):
                            self.assertEqual(ready["navigationSha256"], dict(candidate=pin, game=run.sha(original)))
            ctx.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
