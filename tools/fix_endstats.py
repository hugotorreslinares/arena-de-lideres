
import re, pathlib
p = pathlib.Path("/Users/hugotorres/proyectos-web/arena-de-lideres/src/main.js")
t = p.read_text(encoding="utf-8")
pat = re.compile(r"els\['end-stats'\]\.textContent =.*?winner\.leader\.name\);", re.S)
repl = """els['end-stats'].textContent = [
    'Tu líder: ' + (player ? player.leader.name : chr(45)),
    'Bajas: ' + (player ? player.kills : 0),
    'Precisión: ' + acc + '%',
    (winner === player ? '¡Has dominado la plaza!' : 'Ganador: ' + winner.leader.name)
  ].join(String.fromCharCode(10));"""
# quitar el chr(45) python-style: en JS debe ser guion literal
repl = repl.replace("chr(45)", "'—'")
m = pat.search(t)
print("match:", bool(m))
if m:
    t = pat.sub(lambda _: repl, t, count=1)
    p.write_text(t, encoding="utf-8")
    print("reparado")
