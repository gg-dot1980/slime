#!/usr/bin/env python3
"""Check offline replay and exports using a generated event-only recording."""
import argparse
import csv
import io
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def exported_text(page, button):
    with page.expect_download() as pending:
        page.locator("#" + button).click()
    return Path(pending.value.path()).read_text(encoding="utf-8-sig")


def check(viewer):
    events = [
        [0, "start", "v2.22"], [0, "h", 25, 0, 60],
        [100, "kd", "ArrowRight"], [100, "v", 1, 0, 0, "k"],
        [250, "ku", "ArrowRight"], [250, "v", 0, 0, 0, ""],
        [400, "h", 29, 1, 59], [400, "end", "aborted"],
    ]
    run = {"id": "synthetic-01", "version": "v2.22", "label": "local, sample", "events": events}
    external_requests = []
    errors = []

    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        fixture = Path(tmp) / "sample.json"
        fixture.write_text(json.dumps({"format": "slime-rec-1", "runs": [run]}), encoding="utf-8")
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        context = browser.new_context(offline=True, accept_downloads=True)
        page = context.new_page()
        page.on("request", lambda req: external_requests.append(req.url)
                if req.url.startswith(("http:", "https:")) else None)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(viewer.resolve().as_uri())
        page.locator("#file").set_input_files(fixture)
        row = page.locator("#runTable tbody tr")
        expect(row).to_have_count(1)
        row.click()
        expect(page.locator("#detailPanel")).to_be_visible()
        expect(page.locator("#player")).to_be_hidden()
        event_rows = page.locator("#eventRows tr")
        expect(event_rows).to_have_count(len(events))
        event_rows.nth(2).get_by_role("button").click()
        expect(page.locator("#inputState")).to_contain_text("ArrowRight")
        event_rows.nth(4).get_by_role("button").click()
        expect(page.locator("#inputState")).not_to_contain_text("ArrowRight")

        runs = list(csv.DictReader(io.StringIO(exported_text(page, "csvRuns"))))
        assert len(runs) == 1
        assert runs[0]["id"] == run["id"] and runs[0]["label"] == run["label"]
        assert (runs[0]["result"], runs[0]["size"], runs[0]["events"]) == ("aborted", "29", str(len(events)))

        raw = list(csv.reader(io.StringIO(exported_text(page, "csvEvents"))))
        assert raw[1:] == [[run["id"], run["version"], *map(str, event)] for event in events]
        samples = list(csv.DictReader(io.StringIO(exported_text(page, "csvSamples"))))
        assert [r["t_ms"] for r in samples] == ["0", "100", "200", "300", "400"]
        assert [r["dx"] for r in samples] == ["0", "1", "1", "0", "0"]
        assert (samples[-1]["size"], samples[-1]["eaten"]) == ("29", "1")

        export = json.loads(exported_text(page, "json"))
        assert export["format"] == "slime-rec-1" and len(export["runs"]) == 1
        restored = export["runs"][0]
        assert all(restored[key] == value for key, value in run.items())
        assert restored.get("video") is None
        assert not errors, errors
        assert not external_requests, external_requests
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--page", type=Path, default=Path(__file__).resolve().parents[1]
                        / "tools" / "recording-analysis" / "index.html")
    check(parser.parse_args().page)
    print("PASS: offline event replay, three CSV exports, and JSON round-trip")
