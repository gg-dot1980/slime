"""Build a standalone candidate. Its two first-party game files are served unchanged."""
import argparse
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('factory', type=Path)
parser.add_argument('release', help='Canonical grow-N strategy identifier')
parser.add_argument('output', type=Path)
args = parser.parse_args()
if not re.fullmatch(r'grow-[1-9][0-9]*', args.release):
    parser.error('Expected grow-N')
factory = args.factory.read_text()
if not re.search(r'function\s+createController\s*\(', factory) or '</script' in factory.lower():
    parser.error('Invalid factory')
client = (HERE / 'pursuit-expiry.js').read_text() + '\n' + (HERE / 'mobile-client.js').read_text().replace('@@RELEASE@@', args.release)
page = (HERE / 'mobile-page.html').read_text().replace('@@TITLE@@', 'Grow' + args.release.split('-')[1] + ' · 手機搖桿')
args.output.write_text(page.replace('@@RELEASE@@', args.release).replace('@@CLIENT@@', client).replace('@@PLANNER@@', factory))
