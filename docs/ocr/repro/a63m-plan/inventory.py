from run import *
games={}
for v in V:
 s=game(v)
 speed='Math.max(92,260-Math.max(0,player.r-25)*.65)*colorSpeed(player.color)'
 assert all(x in s for x in ['player.r>=s.r*1.08','player.r>=200','(player.r+s.r)*.72',speed])
 games[v]=dict(spawn=s.split('function randomNpcRadius(){')[1].split('}')[0],speed=speed,split='none' if 'function splitNpc' not in s else ('area' if 'minShare=' in s else 'radius'),cap=200 if 'MAX_SIZE=200' in s else None)
(D/'physics.json').write_text(json.dumps(dict(contact=.72,eatRatio=1.08,goal=200,gameLimit=300,experimentLimit=150,games=games),indent=2))
