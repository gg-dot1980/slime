"""Synthetic offline evidence fixtures. No game process, browser or network."""
from contextlib import redirect_stdout
import fcntl
import io
import json
import sys
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import verify


PIN = "a" * 64
CONTROL = "b" * 64


def base(slot, event):
    version = verify.EDITIONS[(slot - 1) % 2] if slot <= 60 else verify.EDITIONS[int(slot > 63)]
    return dict(event=event, slot=slot, version=version, smoke=False)


def result(slot, outcome="win", seconds=132.125):
    row = base(slot, "result")
    if outcome == "invalid":
        return dict(row, outcome=outcome, error="Synthetic infrastructure interruption")
    edition = row["version"]
    token = verify.sha(str(slot).encode())
    start = dict(edition=edition, framePath="/" + edition, runIdSha256=token,
                 candidateSha256=CONTROL, gameSha256=verify.GAMES[edition][1])
    size = 203.0625 if outcome == "win" else 141.5
    row.update(nativeStart=start, released=True, keyboardDown=1, canvas=[2250, 1308],
               outcome=outcome, gameSeconds=seconds, terminalSize=size)
    if outcome == "timeout":
        row.update(remainingHud="02:29")
        return row
    row.update(visibleResult="成功過關！" if outcome == "win" else "被大史萊姆吞掉了",
               nativeScore=dict(edition=edition, runIdSha256=token, scoreCount=1, seconds=seconds, size=size))
    return row


def native_event(slot):
    return dict(base(slot, "native-start"), nativeStart=result(slot)["nativeStart"])


def single(row):
    return [base(1, "reserve"), native_event(1), row]


def events(slots, exceptions=None):
    rows = []
    for s in slots:
        rows.append(base(s, "reserve"))
        outcome = (exceptions or {}).get(s, "win")
        if outcome:
            if outcome != "invalid":
                rows.append(native_event(s))
            rows.append(result(s, outcome, 150 if outcome == "timeout" else 132.125))
    return rows


def check(rows, held=False):
    raw = b"".join((json.dumps(x) + "\n").encode() for x in [{"event":"protocol","fingerprint":PIN}, *rows])
    return verify.evaluate(raw, PIN, CONTROL, held)


class Audit(unittest.TestCase):
    def test_boundary_exact_native_fraction(self):
        for seconds, outcome in [(149.999,"win"), (150,"win"), (150.000001,"timeout")]:
            row = result(1, seconds=seconds)
            row["outcome"] = outcome
            self.assertEqual(check(single(row))["counts"]["v2.13"][outcome], 1)

    def test_archived_and_live_reservation(self):
        rows = events(range(1, 8), {1:"invalid", 3:"invalid", 5:"invalid", 7:None})
        self.assertEqual(check(rows)["state"], "void")
        live = check(rows, True)
        self.assertEqual(live["state"], "in_progress")
        self.assertEqual(live["counts"]["v2.13"]["running"], 1)
        self.assertEqual(live["counts"]["v2.22"]["valid"], 3)
        with self.assertRaises(ValueError):
            check(rows + events([8]))

    def test_durable_native_event(self):
        row = result(1)
        for bad in [[base(1,"reserve"), row],
                    [base(1,"reserve"),native_event(1),native_event(1),row],
                    [native_event(1)], events([1])+[native_event(1)]]:
            with self.assertRaises(ValueError):
                check(bad)
        rows=events(range(1,8), {1:"invalid",3:"invalid",5:"invalid",7:None})+[native_event(7)]
        self.assertEqual(check(rows,True)["counts"]["v2.13"]["running"],1)
        self.assertEqual(check(rows,False)["counts"]["v2.13"]["incomplete"],1)
        self.assertEqual(check(rows,False)["state"],"void")
        self.assertEqual(check(rows,False)["counts"]["v2.13"]["incompleteNativeStarts"],1)
        self.assertEqual(check(rows,True)["counts"]["v2.13"]["incompleteNativeStarts"],0)
        interrupted = [base(1,"reserve"),native_event(1),dict(result(1,"invalid"),nativeStart=row["nativeStart"])]
        self.assertEqual(check(interrupted)["counts"]["v2.13"]["invalid"],1)
        interrupted[-1]["nativeStart"]=dict(row["nativeStart"],framePath="/v2.22")
        with self.assertRaises(ValueError):
            check(interrupted)
        for field, bad in [("gameSha256","0"*64),("edition","v2.22"),("framePath","/v2.22")]:
            altered=native_event(1)
            altered["nativeStart"][field]=bad
            with self.assertRaises(ValueError):
                check([base(1,"reserve"),altered])

    def test_settlement_identity_and_release_tampering(self):
        edits = [
            ("nativeStart","framePath","/v2.22"), ("nativeStart","edition","v2.22"),
            ("nativeStart","candidateSha256","0"*64), ("nativeStart","gameSha256","0"*64),
            ("nativeScore","runIdSha256","2"*64), ("nativeScore","edition","v2.22"),
            ("nativeScore","seconds",150.016), ("nativeScore","size",199),
            ("nativeScore","scoreCount",2), ("nativeScore","scoreCount",True),
            (None,"released",False), (None,"keyboardDown",0), (None,"canvas",[2249,1308]),
            (None,"nativeScore",{}), (None,"visibleResult","unknown"), (None,"terminalSize",float("nan")),
        ]
        for field, key, value in edits:
            with self.subTest(field=field, key=key, value=value):
                row = result(1)
                dest = row[field] if field else row
                dest[key] = value
                with self.assertRaises((KeyError, ValueError)):
                    check(single(row))

    def test_late_native_and_rounded_size(self):
        for row in [result(1, seconds=150.016), result(1)]:
            if row["gameSeconds"] < 150:
                row["terminalSize"] = row["nativeScore"]["size"] = 199.999
            with self.assertRaises(ValueError):
                check(single(row))

    def test_death_and_cutoff_observations(self):
        death = result(1, "death", 150)
        self.assertEqual(check(single(death))["counts"]["v2.13"]["death"],1)
        row = result(1, "timeout", 150)
        self.assertEqual(check(single(row))["counts"]["v2.13"]["timeout"],1)
        for clock in ["02:30", "02:60", "05:00"]:
            with self.assertRaises(ValueError):
                check(single(dict(row, remainingHud=clock)))

    def test_reused_run_and_holes(self):
        rows = events([1,2])
        token = rows[1]["nativeStart"]["runIdSha256"]
        rows[-2]["nativeStart"]["runIdSha256"] = token
        rows[-1]["nativeStart"]["runIdSha256"] = rows[-1]["nativeScore"]["runIdSha256"] = token
        with self.assertRaises(ValueError):
            check(rows)
        for bad in [events([2]), events([1])+events([1]), [result(1)], [base(1,"reserve"),base(2,"reserve"),result(1)]]:
            with self.assertRaises(ValueError):
                check(bad)

    def test_verdicts_and_exact_replacement_order(self):
        valids = range(1,61)
        outcome = {s:"death" for s in range(31,61)}
        self.assertEqual(check(events(valids,outcome))["state"], "passed")
        outcome[2] = "death" # v2.13 still has 15 wins, v2.22 now has 14.
        self.assertEqual(check(events(valids,outcome))["state"], "failed")
        rows = events(valids,{1:None,2:"invalid"})
        self.assertEqual(check(rows)["state"],"in_progress")
        self.assertEqual(check(rows + events([61,64]))["state"],"passed")
        for skips in [[62],[64],[61,62],[61,65]]:
            with self.assertRaises(ValueError):
                check(rows + events(skips))
        self.assertEqual(check(events(valids,{2:"invalid"})+events([64]))["state"],"passed")
        with self.assertRaises(ValueError):
            check(events(valids) + events([61]))

    def test_frozen_files_and_external_protocol_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src").mkdir()
            games = {}
            for edition, (filename, _) in verify.GAMES.items():
                data = ("synthetic " + edition).encode()
                (root / filename).write_bytes(data)
                games[edition] = (filename, verify.sha(data))
            candidate = root / "candidate.html"
            candidate.write_text("synthetic fixture")
            runner = root / "run.py"
            runner.write_text("fixture")
            src = {name:pin for name,pin in games.values()}
            src["candidate.html"] = verify.sha(candidate.read_bytes())
            protocol = root / "protocol.json"
            protocol.write_text(json.dumps(dict(sourceHashes=src, runnerSha256=verify.sha(runner.read_bytes()),
                deadlineSeconds=150, environment=dict(viewport=[2560,1440],canvas=[2250,1308],dpr=1))))
            pin = verify.sha(protocol.read_bytes())
            with patch.dict(verify.GAMES, games):
                self.assertEqual(verify.frozen(protocol, pin, root, runner)["sourceHashes"], src)
                with self.assertRaises(ValueError):
                    verify.frozen(protocol, "f"*64, root, runner)
                # Real file lock + exported prefix + original receipt, all inside this temporary fixture.
                log = root / "natural.jsonl"
                archive = root / "archive.jsonl"
                receipt = root / "progress.json"
                evt = native_event(1)
                evt["nativeStart"]["candidateSha256"] = src["candidate.html"]
                log.write_text("".join(json.dumps(r)+"\n" for r in
                    [{"event":"protocol","fingerprint":pin},base(1,"reserve"),evt]))
                def cli(path, *options):
                    argv = ["verify.py",str(path),"--protocol",str(protocol),"--protocol-sha256",pin,
                            "--source-root",str(root),*map(str, options)]
                    with patch.object(sys,"argv",argv), redirect_stdout(io.StringIO()) as result:
                        verify.main()
                    return json.loads(result.getvalue())
                with self.assertRaises(ValueError):
                    cli(log)
                with log.with_suffix(".lock").open("wb") as writer:
                    fcntl.flock(writer, fcntl.LOCK_EX)
                    live = cli(log,"--emit",receipt,"--export-log",archive)
                self.assertEqual(live["counts"]["v2.13"]["running"],1)
                self.assertEqual(live["counts"]["v2.13"]["nativeStarts"],1)
                self.assertEqual(cli(log)["counts"]["v2.13"]["incompleteNativeStarts"],1)
                self.assertEqual(live, cli(archive,"--receipt",receipt))
                with self.assertRaises(ValueError):
                    cli(archive)
                with self.assertRaises(ValueError):
                    cli(log,"--export-log",log)
                with archive.open("ab") as out:
                    out.write(b" ")
                with self.assertRaises(ValueError):
                    cli(archive,"--receipt",receipt)
                for path in [candidate, runner, *(root / filename for filename,_ in games.values())]:
                    raw = path.read_bytes()
                    path.write_bytes(raw+b"!")
                    with self.assertRaises(ValueError):
                        verify.frozen(protocol, pin, root, runner)
                    path.write_bytes(raw)


if __name__ == "__main__":
    unittest.main()
