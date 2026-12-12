
import pathlib
ROOT = pathlib.Path("/Users/hugotorres/proyectos-web/arena-de-lideres")
NL = chr(10)

def sub(path, pairs):
    t = path.read_text(encoding="utf-8")
    for a, b in pairs:
        n = t.count(a)
        print(path.name, n, a[:46])
        t = t.replace(a, b)
    path.write_text(t, encoding="utf-8")

sub(ROOT / "index.html", [
    ('<div class="kicker">FPS · DEATHMATCH · NAVEGADOR</div>', ""),
    ("<h1>ARENA DE <span>LÍDERES</span></h1>", "<h1>Arena de <span>Líderes</span></h1>"),
    ('<p class="tagline">Seis líderes del mundo. Un rifle. Poderes según su historia.<br>Elige tu líder y domina la plaza.</p>', '<p class="tagline">Seis líderes, un rifle y poderes según su historia</p>'),
    ("CARGANDO MODELOS…", "Cargando modelos…"),
    ("<h2>PAUSA</h2>", "<h2>Pausa</h2>"),
    (">REANUDAR<", ">Reanudar<"),
    (">CAMBIAR LÍDER<", ">Cambiar líder<"),
    ('<div class="kicker">FIN DEL ENFRENTAMIENTO</div>', ""),
    (">BLASTER-E<", ">Blaster-e<"),
    ("Juego satírico ficticio hecho por fans. Sin afiliación con las personas retratadas ni con ningún partido.<br>Modelos 3D: Kenney (CC0) y ejemplos de three.js. Ver créditos en el menú de créditos / documentación.", "Juego satírico ficticio hecho por fans, sin afiliación con las personas retratadas ni con ningún partido. Modelos 3D: Kenney (CC0) y ejemplos de three.js"),
])
sub(ROOT / "src/main.js", [
    ("¡DEFINITIVA LISTA! Pulsa E", "Definitiva lista — pulsa E"),
    ("¡LISTO!", "Listo"),
    (" bajas!'", " bajas'"),
    ("(¡HEADSHOT!)", "(headshot)"),
    ("· ¡DESARMADO!", "· desarmado"),
    ("¡Has dominado la plaza!", "Has dominado la plaza"),
    ("textContent = 'JUGAR'", "textContent = 'Jugar'"),
    ("ERROR CARGANDO MODELOS", "Error cargando modelos"),
    ("MARCADOR · objetivo ", "Marcador · objetivo "),
])
rp = ROOT / "src/roster.js"
lines = rp.read_text(encoding="utf-8").splitlines()
out = []
for ln in lines:
    s = ln.rstrip()
    if "desc:" in s and s.endswith(".'"):
        s = s[:-2] + "'"
    elif "desc:" in s and s.endswith("." + "',"):
        s = s[:-3] + "',"
    out.append(s)
rp.write_text(NL.join(out) + NL, encoding="utf-8")
print("roster ok")
