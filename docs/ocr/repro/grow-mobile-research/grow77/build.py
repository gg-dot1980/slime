"""Rebuild the desktop pair-glow candidate from the pinned Grow75 page."""
from hashlib import sha256
from pathlib import Path
import argparse

def apply_pair_forecast(parent):
    if sha256(parent).hexdigest() != 'd2a0ab2fc5b934e6504587be4ae6bd3cbee6e82b4523c18fb687e60fb6ebf900':
        raise ValueError('Unexpected Grow75 source')
    page=parent.decode()
    start=page.index('  // One visible-pair absorption envelope')
    end=page.index('  const hazards = [], meals = [];',start)
    pair=page[start:end]
    prefix,hunt=page.split('function planHunt47(',1)
    anchor='  const hazards = [], meals = [];'
    assert hunt.count(anchor)==1
    hunt=hunt.replace(anchor,pair+anchor)
    anchor='    const red = o.isRed || o.mapRed;'
    assert hunt.count(anchor)==1
    hunt=hunt.replace(anchor,'    if (finite(o.pairGrowthUpper)) o.upper = Math.max(o.upper, o.pairGrowthUpper);\n'+anchor)
    hunt=hunt.replace('return {...chosen, target, escapeHold54,','return {...chosen, target, ...(pairGrowthWitnesses ? {pairGrowthWitnesses} : {}), escapeHold54,')
    page=prefix+'function planHunt47('+hunt
    return page.replace('Grow75 · 桌機尾程補食','Grow77 · NPC 吞食後避讓').replace('Grow75 · v2.22 桌機尾程補食','Grow77 · v2.22 NPC 吞食後避讓').encode()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('parent',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    args.output.write_bytes(apply_pair_forecast(args.parent.read_bytes()))
