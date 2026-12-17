"""Isolated observer added to the DET diagnostic only. Store output outside Git."""
from run import D
def observe(src,runner):
 assert src.count('absorbSlime(player,s);')==1
 assert src.count('else if(s.r>=player.r*1.08){endGame();')==1
 src=src.replace('absorbSlime(player,s);','absorbSlime(player,s);meal63(s,net);')
 src=src.replace('else if(s.r>=player.r*1.08){endGame();','else if(s.r>=player.r*1.08){cause63(s);endGame();')
 src=src.replace('let state63=0;', (D/'encounters.js').read_text()+'\nlet state63=0;')
 runner=runner.replace('if(i%3===0){','w.observe63(i,window.seenObjects||[],d,str);if(i%3===0){')
 runner=runner.replace('return {dims,samples','return {observer:w.report63(),dims,samples')
 return src,runner

def touch(src,runner):
 src=src.replace('state63=seed;startGame();','state63=seed;useJoystick();startGame();')
 assert 'useJoystick();startGame()' in src
 pos=runner.index(' function steer(str)')
 end=runner.index(' for(let i=0;i<seconds',pos)
 return src,runner[:pos]+(D/'virtual-touch.js').read_text()+runner[end:]
