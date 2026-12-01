"""Use the frozen Grow60 runner and record Grow61's applied escape decisions."""
from pathlib import Path
import signal
import sys

parent_runner = Path(__file__).resolve().parents[1] / "grow60" / "runner"
sys.path.insert(0, str(parent_runner))
import run

if __name__ == "__main__":
    field = "    tilt: elem('tiltToggle')"
    if run.SNAPSHOT.count(field) != 1:
        sys.exit("Frozen runner snapshot differs from the expected source")
    run.SNAPSHOT = run.SNAPSHOT.replace(field, "    escapeGuard61Applied: s.escapeGuard61Applied ?? null,\n" + field)

    def interrupt(_signum, _frame):
        raise KeyboardInterrupt()

    signal.signal(signal.SIGTERM, interrupt)
    try:
        run.main()
    except (OSError, ValueError, RuntimeError) as error:
        sys.exit(str(error))
