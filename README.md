# Arena de Líderes — FPS en navegador

FPS deathmatch en navegador con teclado y ratón. Seis líderes del mundo (sátiras ficticias) se enfrentan en una plaza urbana: tú eliges un líder y luchas contra bots que usan poderes según su historia.

## Jugar

Requisitos: navegador moderno con WebGL2 (Chrome, Edge, Firefox, Safari de escritorio).

Modo desarrollo (con recarga en vivo):

    export PATH="$HOME/.nvm/versions/node/v24.19.0/bin:$PATH"
    npm install
    npm run dev

Luego abre la URL que imprime Vite (normalmente http://localhost:5173).

Versión compilada para publicar en cualquier hosting estático:

    npm run build
    npm run preview

## Controles

- WASD mover · Ratón mirar · Click izquierdo disparar · Click derecho apuntar
- Shift correr · Espacio saltar · C agacharse · R recargar
- Q habilidad especial · E definitiva (se carga haciendo daño) · Esc pausa

## Modo demo automático (bots contra bots, vista del jugador)

    http://localhost:5173/?demo=1

Parámetros extra de prueba: target=N (bajas para ganar) y ts=N (escala de tiempo 1-6).

Multijugador en local: terminal 1 con «node server/server.mjs», terminal 2 con «npm run dev». En el menú: Crear partida (te da un código de 4 letras) o Unirse escribiendo el código de un amigo. La versión desplegada conecta al servidor Fly.io configurado en tiempo de build (VITE_WS_URL).

## Documentación

- docs/DOCUMENTACION.md — tecnologías, arquitectura, pipeline Blender y todas las decisiones.
- docs/CREDITOS.md — fuentes y licencias de modelos, sonidos y texturas.

Juego satírico ficticio hecho por fans. Sin afiliación con las personas retratadas ni con ningún partido o gobierno.
