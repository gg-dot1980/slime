"""Offline evidence, release and restart regressions. No natural starts."""
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

from mobile_ledger import PLAN, PLANS, append, browser_lock, database_path, read_summary, summarize, writer
from run import CANVAS, GAME_BLOBS, ORIGIN, VIEWPORT, NativeScoreSink, classify, controls_verified, install_routes


def snapshot(**updates):
    return dict({"result": False, "ending": False, "overlay": False, "title": "",
                 "description": "", "size": 25, "remaining": "05:00"}, **updates)


class EvidenceTest(unittest.TestCase):
    def test_deadline_and_ending(self):
        self.assertIsNone(classify(snapshot(remaining="02:30", size=200)))
        self.assertEqual(classify(snapshot(remaining="02:29", size=200)), ("deadline", 150))
        self.assertIsNone(classify(snapshot(remaining="02:29", ending=True)))
        self.assertIsNone(classify(snapshot(remaining="00:00", overlay=True)))

    def test_native_visible_panel_and_game_time(self):
        cases = [
            ("成功過關！", "體型已達 200，成功存活！\n遊玩時間 02:30", "win", 150),
            ("You win!", "You reached size 200 and survived!\nPlay time 02:31", "late-win", 151),
            ("You win?", "You reached size 200 and survived!\nPlay time 00:02", "unknown", 2),
            ("You win!", "Play time 02:30", "unknown", 150),
            ("You win!", "You reached size 200 and survived!", "unknown", None),
            ("被大史萊姆吞掉了", "遊玩時間 00:00", "death", 0),
            ("You were eaten!", "Play time 00:04", "death", 4),
            ("Time's up!", "Play time 05:00", "game-timeout", 300),
        ]
        for title, description, outcome, seconds in cases:
            with self.subTest(title=title, description=description):
                s = snapshot(result=True, overlay=True, title=title, description=description, size=198)
                score = {"seconds": seconds, "size": 200}
                self.assertEqual(classify(s, score), (outcome, seconds))

    def test_fractional_clock_crosses_boundary_with_identical_visible_clocks(self):
        for elapsed, displayed, expected in ((149.999, "02:29", "win"), (150.0, "02:30", "win"),
                                            (150.016, "02:30", "late-win"), (150.999, "02:30", "late-win")):
            panel = snapshot(result=True, overlay=True, title="You win!", remaining="02:30", size=198,
                             description=f"You reached size 200 and survived!\nPlay time {displayed}")
            with self.subTest(elapsed=elapsed):
                self.assertEqual(classify(panel, {"seconds": elapsed, "size": 200}), (expected, elapsed))
        self.assertEqual(classify(panel), ("unknown", None))
        for seconds in (None, False, -1, 149.999, 301, float("nan"), float("inf"), 10**600):
            self.assertEqual(classify(panel, {"seconds": seconds, "size": 200}), ("unknown", None))
        for size in (None, False, float("nan")):
            self.assertEqual(classify(panel, {"seconds": 150, "size": size}), ("unknown", None))
        self.assertEqual(classify(panel, {"seconds": 150, "size": 199.999}), ("unknown", 150))
        live = snapshot(size=201, remaining="02:30")
        self.assertIsNone(classify(live, {"seconds": 150, "size": 201}))

    def test_local_score_route_is_bound_to_one_original_frame_and_run(self):
        for edition in GAME_BLOBS:
            with self.subTest(edition=edition):
                sink, context = NativeScoreSink(edition), Mock()
                install_routes(context, "/candidate", b"candidate", {edition: b"game"}, sink)
                serve = context.route.call_args.args[1]
                frame = Mock(url=ORIGIN + "/" + edition)
                def send(path, body, source=frame, method="POST", origin=ORIGIN):
                    route = Mock(request=SimpleNamespace(url=origin + path, method=method, frame=source,
                                                        post_data=json.dumps(body)))
                    serve(route)
                    if route.abort.called:
                        self.assertFalse(route.fulfill.called)
                        return None
                    return route.fulfill.call_args.kwargs["json"]
                self.assertIsNone(send("/api/runs", {"version": edition}))
                sink.frame = frame
                self.assertIsNone(send("/api/runs", {"version": edition}, source=Mock(url=frame.url)))
                self.assertIsNone(send("/api/runs", {"version": edition}, origin="https://example.test"))
                self.assertIsNone(send("/api/runs", {"version": "other"}))
                self.assertIsNone(send("/api/scores", {"run": None, "size": 200, "seconds": 1}))
                self.assertEqual(send("/api/profile", {"nickname": "sample"}), {})
                token = send("/api/runs", {"version": edition})["run"]
                self.assertIsNone(send("/api/runs", {"version": edition}))
                payload = {"run": token, "size": 201.5, "seconds": 150.016, "eaten": 22}
                self.assertIsNone(send("/api/scores", {**payload, "run": "previous"}))
                self.assertIsNone(send("/api/scores", payload, method="GET"))
                self.assertIsNone(send("/api/leaderboard", {}, method="GET"))
                self.assertEqual(send("/api/scores", payload), {})
                self.assertEqual(send("/api/scores", payload), {})
                self.assertFalse(sink.conflict)
                self.assertEqual(sink.score, {"size": 201.5, "seconds": 150.016})
                self.assertIsNone(send("/api/scores", {**payload, "seconds": 150}))
                self.assertTrue(sink.conflict)
                self.assertEqual(sink.score["seconds"], 150.016)

    def test_only_actually_requested_controls_need_delivery(self):
        def proof(joy, boost, simultaneous, received_joy, received_boost, received_both):
            return {"requiredPointers": {"joy": joy, "boost": boost, "simultaneous": simultaneous},
                    "receiver": {"downs": {"joy": received_joy, "boost": received_boost},
                                 "maxSimultaneous": received_both}}
        self.assertFalse(controls_verified(proof(0, 0, 0, 0, 0, 0)))
        self.assertTrue(controls_verified(proof(5, 0, 0, 1, 0, 1)))
        self.assertTrue(controls_verified(proof(5, 2, 2, 1, 1, 2)))
        self.assertFalse(controls_verified(proof(5, 2, 2, 1, 0, 1)))
        self.assertFalse(controls_verified({}))


class LedgerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.directory = Path(self.tmp.name)
        self.pin = "a" * 64

    def test_restart_unknown_no_replacement_and_full_denominators(self):
        with writer(self.directory, self.pin, {"protocol": 1}) as db:
            append(db, 1, "start-intent", {"version": PLAN[0]})
        summary = read_summary(self.directory, self.pin)["editions"]["v2.13"]
        self.assertEqual((summary["attempts"], summary["openAttempts"], summary["unverifiedStarts"]), (1, 1, 1))
        self.assertEqual(summary["outcomes"]["unknown"], 1)
        self.assertIsNone(summary["winsPerAttemptPercent"])
        with writer(self.directory, self.pin, {"protocol": 1}) as db:
            with self.assertRaises(ValueError):
                append(db, 1, "start-intent", {"version": PLAN[0]})
            with self.assertRaises(ValueError):
                append(db, 2, "start-intent", {"version": PLAN[1]})
            append(db, 1, "result", {"outcome": "unknown", "releaseVerified": False})
            for slot, edition in enumerate(PLAN[1:], 2):
                append(db, slot, "start-intent", {"version": edition})
                append(db, slot, "native-start", {})
                append(db, slot, "result", {"outcome": "win", "releaseVerified": True})
            totals = summarize(db)
            self.assertTrue(totals["allSlotsSettled"])
            a, b = totals["editions"].values()
            self.assertEqual([a["attempts"], a["observedNativeStarts"], a["winsPerAttemptPercent"]], [4, 3, 75])
            self.assertIsNone(a["fourStartWinPercent"])
            self.assertEqual([b["attempts"], b["observedNativeStarts"], b["fourStartWinPercent"]], [4, 4, 100])
            with self.assertRaises(ValueError):
                append(db, 9, "start-intent", {"version": "v2.13"})
        with self.assertRaisesRegex(ValueError, "contract differs"):
            with writer(self.directory, self.pin, {"protocol": 2}):
                pass

    def test_claim_before_browser_and_impossible_scores(self):
        with browser_lock(self.directory):
            for directory in (self.directory, self.directory / "second-cohort", None):
                with self.assertRaises(BlockingIOError):
                    with browser_lock(directory):
                        pass
        with writer(self.directory, self.pin, {}) as db:
            append(db, 1, "start-intent", {"version": "v2.13"})
            with self.assertRaises(ValueError):
                append(db, 1, "result", {"outcome": "win", "releaseVerified": True})
            append(db, 1, "native-start", {})
            with self.assertRaises(ValueError):
                append(db, 1, "result", {"outcome": "win", "releaseVerified": False})


class ConfirmationTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.pin = "a" * 64
        self.contract = {
            "schema": 1, "browser": "151.0", "browserSha256": "b" * 64, "playwright": "1.62.0",
            "viewport": VIEWPORT, "canvas": CANVAS, "dpr": 1, "touchPoints": 2,
            "strategy": "grow-23", "sizeTarget": 200, "deadlineGameSeconds": 150,
            "sourceBlobs": GAME_BLOBS, "sourceSha256": {v: "c" * 64 for v in GAME_BLOBS},
            "runnerSha256": {f: "d" * 64 for f in ("run.py", "mobile_ledger.py", "touch.py", "touch-bridge.js")},
        }

    @staticmethod
    def record(db, slot, edition, outcome):
        append(db, slot, "start-intent", {"version": edition})
        append(db, slot, "native-start", {})
        append(db, slot, "result", {"outcome": outcome, "releaseVerified": True, "controlVerified": True})

    def explore(self, directory, outcomes):
        with writer(directory, self.pin, self.contract) as db:
            for slot, outcome in enumerate(outcomes, 1):
                self.record(db, slot, PLAN[slot - 1], outcome)

    def cli_summary(self, *args):
        command = [sys.executable, str(Path(__file__).with_name("run.py")), "summary",
                   "--sha256", self.pin, "--state-dir", str(self.directory), *args]
        return json.loads(subprocess.check_output(command, text=True))

    def test_both_explorations_must_be_complete_and_pass_individually(self):
        for name, outcomes in {
            "unfinished": ["win"] * 7,
            "unverified": ["win"] * 7 + ["unknown"],
            "aborted": ["win"] * 7 + ["abort"],
            "v213-below": ["death", "win"] * 3 + ["win", "win"],
            "v222-below": ["win", "death"] * 3 + ["win", "win"],
        }.items():
            with self.subTest(name=name):
                directory = self.directory / name
                self.explore(directory, outcomes)
                with self.assertRaises(ValueError):
                    with writer(directory, self.pin, self.contract, "confirm"):
                        self.fail("Opened confirmation for an ineligible exploration")
                self.assertFalse(database_path(directory, self.pin, "confirm").exists())

    def test_result_without_touch_evidence_cannot_qualify(self):
        self.explore(self.directory, ["win"] * 8)
        with sqlite3.connect(database_path(self.directory, self.pin)) as db:
            db.execute("UPDATE events SET data=? WHERE slot=1 AND stage='result'",
                       (json.dumps({"outcome": "win", "releaseVerified": True, "controlVerified": False}),))
        with self.assertRaisesRegex(ValueError, "touch"):
            with writer(self.directory, self.pin, self.contract, "confirm"):
                self.fail("Opened confirmation with missing control evidence")
        self.assertFalse(database_path(self.directory, self.pin, "confirm").exists())

    def test_confirmation_requires_matching_exploration_contract(self):
        self.explore(self.directory, ["win"] * 8)
        for key, altered in {
            "browserSha256": "e" * 64, "playwright": "changed",
            "sourceBlobs": {}, "sourceSha256": {}, "runnerSha256": {}, "canvas": [800, 600],
        }.items():
            with self.subTest(key=key), self.assertRaises(ValueError):
                with writer(self.directory, self.pin, {**self.contract, key: altered}, "confirm"):
                    self.fail("Opened confirmation under changed conditions")
        wrong_pin = "e" * 64
        with self.assertRaises((ValueError, FileNotFoundError, sqlite3.OperationalError)):
            with writer(self.directory, wrong_pin, self.contract, "confirm"):
                self.fail("Opened confirmation for a different candidate")
        for pin in (self.pin, wrong_pin):
            self.assertFalse(database_path(self.directory, pin, "confirm").exists())

    def test_confirmation_resume_binds_original_exploration_journal(self):
        self.explore(self.directory, ["win"] * 4 + ["death"] * 4)
        with writer(self.directory, self.pin, self.contract, "confirm") as db:
            self.record(db, 1, PLAN[0], "win")
        before = read_summary(self.directory, self.pin, "confirm")
        alternate = self.directory / "alternate"
        self.explore(alternate, ["death"] * 4 + ["win"] * 4)
        self.assertEqual(read_summary(alternate, self.pin), read_summary(self.directory, self.pin))
        database_path(alternate, self.pin).replace(database_path(self.directory, self.pin))
        with self.assertRaises(ValueError):
            with writer(self.directory, self.pin, self.contract, "confirm"):
                self.fail("Resumed confirmation against a replacement exploration journal")
        self.assertEqual(before, read_summary(self.directory, self.pin, "confirm"))

    def test_confirmation_has_independent_slots_and_durable_denominators(self):
        self.explore(self.directory, ["win"] * 4 + ["death"] * 4)
        original = read_summary(self.directory, self.pin)
        confirm = PLANS["confirm"]
        self.assertEqual(tuple(confirm), ("v2.13", "v2.22") * 12)
        with writer(self.directory, self.pin, self.contract, "confirm") as db:
            for stats in summarize(db)["editions"].values():
                self.assertEqual((stats["planned"], stats["attempts"]), (12, 0))
            append(db, 1, "start-intent", {"version": confirm[0]})
        with writer(self.directory, self.pin, self.contract, "confirm") as db:
            with self.assertRaises(ValueError):
                append(db, 1, "start-intent", {"version": confirm[0]})
            with self.assertRaises(ValueError):
                append(db, 2, "start-intent", {"version": confirm[1]})
            append(db, 1, "result", {"outcome": "unknown", "releaseVerified": False})
            for slot, edition in enumerate(confirm[1:], 2):
                self.record(db, slot, edition, "win" if slot <= 12 else "death")
            with self.assertRaises(ValueError):
                append(db, 25, "start-intent", {"version": confirm[0]})
        final = read_summary(self.directory, self.pin, "confirm")
        self.assertEqual(final, self.cli_summary("--phase", "confirm"))
        a, b = final["editions"].values()
        self.assertEqual((a["attempts"], a["completed"], a["wins"], a["outcomes"]["unknown"]), (12, 11, 5, 1))
        self.assertFalse(a["allPlannedVerified"])
        self.assertIsNone(a["plannedStartWinPercent"])
        self.assertEqual((b["completed"], b["wins"], b["plannedStartWinPercent"]), (12, 6, 50))
        self.assertTrue(b["allPlannedVerified"])
        self.assertEqual(original, read_summary(self.directory, self.pin))

    def test_old_database_and_summary_command(self):
        path = self.directory / (self.pin + ".sqlite3")
        with sqlite3.connect(path) as db:
            db.executescript("""
                CREATE TABLE frozen (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
                CREATE TABLE events (seq INTEGER PRIMARY KEY, slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 8),
                                     stage TEXT NOT NULL, utc TEXT NOT NULL, data TEXT NOT NULL);
            """)
            db.execute("INSERT INTO frozen VALUES (1, ?)", (json.dumps({
                **self.contract, "candidateSha256": self.pin, "plan": PLAN}),))
            db.execute("INSERT INTO events VALUES (1, 1, 'start-intent', '2026-11-27', ?)",
                       (json.dumps({"version": PLAN[0]}),))
        report = self.cli_summary()
        self.assertEqual(report["phase"], "mobile-exploration")
        edition = report["editions"]["v2.13"]
        self.assertEqual((edition["planned"], edition["attempts"], edition["openAttempts"]), (4, 1, 1))
        self.assertIsNone(edition["fourStartWinPercent"])


if __name__ == "__main__":
    unittest.main()
