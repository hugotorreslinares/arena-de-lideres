
import pathlib
ROOT = pathlib.Path("/Users/hugotorres/proyectos-web/arena-de-lideres")
NL = chr(10)
HOST = ROOT.name + "-mp.onrender.com"
p = ROOT / "docs/DOCUMENTACION.md"
lines = p.read_text(encoding="utf-8").splitlines()
out = []
for ln in lines:
    if "Fly.io" in ln and "Despliegue:" in ln:
        ln = "- Despliegue: servidor en Render free (blueprint render.yaml en la raíz del repo de GitHub: servicio Node con rootDir server, build npm install, start node server.mjs, health /health, URL " + HOST + "). Frontend en Vercel con VITE_WS_URL=wss://" + HOST + " en tiempo de build; sin esa variable, ws://127.0.0.1:8787 en local (node server/server.mjs). Fly.io descartado: exigía tarjeta para crear la app."
    elif ln.startswith("1. Solo contra"):
        ln = "1. Primero solo contra bots; multijugador añadido después con servidor autoritativo Node+ws (sección 4b), desplegado en Render free con el frontend en Vercel. El modo demo sigue mostrando bots contra bots en local."
    out.append(ln)
p.write_text(NL.join(out) + NL, encoding="utf-8")
print("docs ok, host:", HOST)
