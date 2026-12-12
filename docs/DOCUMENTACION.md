# Arena de Líderes — Documentación técnica

FPS deathmatch para navegador (teclado + ratón) contra bots. El jugador elige entre 6 líderes del mundo —sátiras ficticias— y lucha en una plaza urbana hasta alcanzar un objetivo de bajas (10, 15 o 25). Cada líder tiene una habilidad (Q) y una definitiva (E) temáticas según su personaje público.

Capturas: docs/img/menu.png y docs/img/demo.png.

## 1. Tecnologías usadas

- three.js 0.170 (npm, MIT): render WebGL, GLTFLoader, AnimationMixer (animación esquelética), SkeletonUtils (clonado con huesos), Raycaster (disparo hitscan), sprites y canvas 2D para etiquetas.
- Vite 6 (MIT): servidor de desarrollo y build estático en dist/. Base relativa para funcionar desde cualquier subruta de hosting.
- Node 24: runtime de build únicamente; el juego compilado no lo necesita.
- Blender 4.5.17 LTS: pipeline de assets offline (importar FBX/GLB, limpiar, ensamblar mapa, calcular colliders, exportar GLB, renders QA).
- WebAudio API nativa: síntesis de disparos, impactos, recargas y poderes.
- Scripts Python en tools/: descarga de packs CC0 de Kenney siguiendo su flujo web (download-link con cookies) y de modelos GLB desde threejs.org.

## 2. Estructura del proyecto

- index.html: UI completa (menú, HUD, pausa, fin).
- src/main.js: motor (carga, agentes, IA, física, poderes, efectos, bucle).
- src/roster.js: datos de los 6 líderes (modelo, tinte, velocidad, vida, Q/E, frases).
- src/audio.js: SFX sintetizados + pasos OGG.
- src/style.css: estilos.
- public/models/: soldier.glb, xbot.glb, weapon.glb, map.glb, map-data.json (colliders, waypoints, spawns).
- public/textures y public/sounds: partículas y pasos de Kenney (CC0).
- blend/: scripts Blender reproducibles y previews. tools/: descarga y ajustes. downloads/ (no publicado): originales. docs/: documentación y créditos.

## 3. Ejecución

Desarrollo: npm install + npm run dev. Producción: npm run build + npm run preview. Demo automático (IA contra IA en primera persona): añadir ?demo=1 a la URL. Parámetros de prueba: target=N (bajas para ganar) y ts=N (escala de tiempo 1-6, solo demo).

## 4. Sistemas del juego

Controles y cámara: Pointer Lock sobre el canvas, yaw/pitch con sensibilidad 0.0021 y pitch limitado a ±1.45 rad. WASD relativo a la cámara, Shift correr (7.4 m/s frente a 5.2), Espacio saltar (gravedad 20, impulso 5.4), balanceo al andar y retroceso al disparar. Click derecho: apuntar (FOV 75→50, menos dispersión). Tecla C (mantener): agacharse — baja la vista a 1.02 m, velocidad x0.52, dispersión x0.55 y reduce la altura de impacto recibida. Si el Pointer Lock falla (iframe/headless), la mira pasa a modo posición del ratón: bordes de pantalla giran, centro quieto, click izquierdo libre para disparar; disparo y ADS nunca dependen del lock. Movimiento con aceleración y fricción (sin cambios instantáneos de velocidad, control aéreo reducido), bob lateral y vertical ligado a la velocidad, inclinación de cámara al strafear, hundimiento al aterrizar según velocidad de caída y empuje de FOV al esprintar. Los bots comparten el mismo suavizado de velocidad.

Física y colisiones (sin motor externo): agentes como círculos de radio 0.45 m contra AABBs del mapa (minX/maxX/minZ/maxZ/top generados en Blender), con deslizamiento y altura de suelo que permite saltar sobre cajas bajas. Perímetro cerrado por los edificios y límite ±29.5 m. Los muros de Donald T. son colliders dinámicos temporales.

Disparo hitscan: un raycast por disparo desde la cámara (jugador) o el ojo (bot), con cono de dispersión según apuntado/movimiento (reducido tras playtest: quieto 0.009, andando 0.012, ADS 0.002, agachado x0.55). Se cruzan agentes vivos, muros activos y mapa; gana el impacto más cercano. Cada agente tiene hitbox proxy cilindro invisible (radio 0.42, altura 1.75) además de su malla, para que impactos visualmente correctos no fallen en los huecos del modelo. Daño del jugador 25 por bala al cuerpo (4 balas a 100 de vida; Trump con 115 necesita 5) y 50 en headshot x2 por encima de 1.42 m sobre los pies (2-3 balas), con caída del 28% más allá de 30 m; daño de bots 13 por bala. Números de daño flotantes amarillos (rojos en headshot) sobre el enemigo impactado. Fogonazos, trazadoras y chispas de impacto. Los bots strafing en banda se movieron a x0.72 de velocidad tras el mismo playtest.

IA de bots: decisión cada 0.18 s. Objetivo: enemigo visible más cercano (línea de visión por segmentos contra AABBs altas) o el más cercano si no hay visibilidad. Movimiento: con visión mantiene banda de distancia (avanza/retrocede) y strafing lateral; sin visión va al mejor waypoint (hay 19) minimizando distancia a sí mismo y al objetivo. Anti-atasco con waypoint aleatorio tras 0.8 s sin progresar. Disparo por ráfagas de 3-7 con error angular creciente con la distancia. Poderes por heurística según vida, visibilidad y definitiva cargada.

Poderes: temporizadores fx por agente (velocidad, daño recibido, cadencia, daño, error de puntería, desarme, invulnerabilidad) y escudo absorbente. La definitiva se carga al 0.85% por punto de daño y +25 por baja. Tabla:

- Donald T. — El Constructor (Xbot carmesí, 115 vida): Q Muro Dorado, muro frontal 4.4x2.3 m durante 4 s (cd 14). E Trato Imposible, invulnerable 4 s + cura 40.
- Vladimir P. — El Estratega (Soldier oliva, 100): Q Movimiento Estratégico, teletransporte de 8 m (cd 9). E Escarcha, ralentiza 45% en 13 m durante 4 s.
- Xi J. — El Planificador (Soldier azul, 105): Q Plan Quinquenal, +35% velocidad y −25% daño durante 5 s (cd 16). E Dragón Rojo, cadencia x2 y daño +50% durante 6 s.
- Emmanuel M. — El Orador (Xbot azul marino, 95): Q Oratoria, error x2.3 y −20% velocidad en 22 m durante 4 s (cd 13). E Discurso, ralentiza 50% a todos durante 4 s.
- Lula — El Rally (Soldier arena, 110): Q Rally Popular, cura 35 y +20% velocidad (cd 15). E La Multitud, cura 50 y escudo de 50.
- Claudia S. — La Científica (Xbot verde azulado, 95): Q Veto EMP, desarma al más cercano 2.5 s (cd 12). E Pulso Solar, 45 de daño en 10 m + desarme 2 s.

Efectos: bursts de sprites Kenney, anillos de teletransporte/EMP, fogonazos, muros translúcidos, etiquetas de nombre (canvas 2D). Muerte: caída rotando el grupo; reaparición a los 2.4 s en el spawn más alejado del asesino con 1.6 s de invulnerabilidad.

Audio: síntesis WebAudio (ruido filtrado + osciladores) para disparos, impactos, recargas y poderes; pasos con OGG CC0 de Kenney. Nada de audio de juegos comerciales.

HUD/menús en español: marcador, killfeed, vida con escudo, munición/recarga, tarjetas Q/E, avisos, viñeta de daño, hitmarker (rojo en headshot), pausa con Esc, fin con estadísticas (bajas, muertes, precisión).

## 4b. Multijugador (servidor autoritativo)

- server/server.mjs: servidor Node + ws en un solo fichero. Simula salas a 30 Hz sobre map-data.json (misma física AABB, hitscan en servidor contra cilindros, poderes y bots portados desde src/). Snapshots a 15 Hz; inputs de cliente a 20 Hz.
- Salas con código de 4 letras: Crear partida (anfitrión, elige objetivo) o Unirse con código. Siempre 6 agentes por sala: los humanos ocupan huecos de bot y el resto son bots del servidor. Si un humano se desconecta, su agente pasa a bot.
- Cliente (bloque MP en src/main.js): predicción local de movimiento con corrección suave contra snapshot, interpolación de remotos a 15 Hz, eventos (trazadoras, muros, teleportes, anillos, hitmarker, killfeed, fin). Vida, munición, escudo, definitiva y enfriamientos se sincronizan desde el servidor.
- Despliegue: servidor en Render free (blueprint render.yaml en la raíz del repo de GitHub: servicio Node con rootDir server, build npm install, start node server.mjs, health /health, URL arena-de-lideres-mp.onrender.com). Frontend en Vercel con VITE_WS_URL=wss://arena-de-lideres-mp.onrender.com en tiempo de build; sin esa variable, ws://127.0.0.1:8787 en local (node server/server.mjs). Fly.io descartado: exigía tarjeta para crear la app.
- Limitaciones v1: sin reconexión ni espectadores; el anfitrión inicia la partida al crear sala; el audio de disparos lejanos se sintetiza por evento de trazadora.

## 5. Pipeline de assets (Blender)

Descarga: tools/download_assets.py reproduce el flujo web de Kenney (página del pack, data-download-id, endpoint download-link con cookies/Referer y descarga firmada) y descarga Soldier/Xbot desde threejs.org. Originales en downloads/ (fuera de public).

Personajes (blend/prep_characters.py): importar GLB, borrar un objeto fantasma icosphere sin material que crea el importador (no existe en los GLB finales, verificado parseando el contenedor), conservar Idle/Walk/Run (más agree en Xbot), exportar GLB con modo de animación por acciones. Se intentó retargetizar sobre Michelle y ReadyPlayerMe (delta en espacio world con alineación); el QA visual mostró brazos torcidos por convenciones distintas entre rigs (origen en cm, facing opuesto). Decisión: descartar esos retargets y usar las dos bases nativas correctas, diferenciando líderes por tinte, escala, corpulencia, velocidad, vida, etiqueta y poderes.

Arma (blend/prep_weapon.py): inspección de dimensiones de los 18 blasters; elegido blaster-e (1.39 m, con mira y cargador). Orientación en three.js: eje del cañón en Y con la boca en +Y; rotación de grupo −90° en X hasta apuntar al centro con el cargador abajo (verificado por captura).

Mapa (blend/prep_map.py): piezas FBX reales de City Kit Commercial/Roads y Blaster Kit. Anillo de edificios a ±34 m con hueco al norte, capitolio con rascacielos escalado, obelisco central, cajas apiladas, barreras, contenedores, postes y conos. Kenney mide en unidades ~1: la primera exportación salió en miniatura (detectado por renders QA) y se corrigió por escalas (edificios x9, capitolio x13, cajas x2.2, barreras x1.7, contenedores x1.6, postes x2.2, obelisco x3.2). Suelo y disco de plaza: geometría autorada en Blender con materiales simples (única geometría nativa). Cada pieza registra su AABB world convertida a three (x, z, −y) en map-data.json con waypoints y spawns. QA con renders superior y 3/4 (correcta topológica; una cámara 3/4 quedó dentro de un edificio de esquina, artefacto de preview sin impacto en juego).

Optimización: atlas único de texturas Kenney, personajes de 7-28k vértices, mapa de 3 MB, sombras 2048 con normalBias (la primera pasada dejaba acné en el suelo), pixelRatio máx. 1.75. dist/ ≈ 9.7 MB.

## 6. Decisiones tomadas

1. Primero solo contra bots; multijugador añadido después con servidor autoritativo Node+ws (sección 4b), desplegado en Render free con el frontend en Vercel. El modo demo sigue mostrando bots contra bots en local.
2. Caricatura con tintes/etiquetas en lugar de likeness realista: no hay packs gratuitos fiables de políticos reales; menos riesgo legal y mejor rendimiento.
3. Bases Soldier/Xbot nativas tras descartar retargets rotos (ver pipeline). Al publicar, sustituir por CC0 de Quaternius siguiendo el mismo pipeline.
4. Hitscan en lugar de proyectiles: precisión y simplicidad; trazadoras para feedback.
5. Física ligera propia (círculo vs AABB) en lugar de cannon-es: los colliders ya venían de Blender y no hay objetos dinámicos.
6. Waypoints + steering en lugar de navmesh: suficiente en plaza abierta.
7. Disparos sintetizados por WebAudio: sin pack CC0 limpio localizado y cero audio de terceros.
8. Nada de Call of Duty (nombre, assets, sonidos): FPS genérico con aviso de sátira ficticia en el menú.
9. Blender 4.5.17 LTS como techo en este Mac Intel: Blender 5.x solo publica macOS Apple Silicon (verificado en el mirror oficial: x64 hasta 4.5.17). En 4.5 las skills 5.x solo difieren en nombres de engine EEVEE y detalles menores de API. Respaldo 4.3.2 conservado en /Applications/Blender-4.3.2.app.
10. Escritorio teclado+ratón; sin táctil en v1 por alcance.
11. Español en UI y documentación.
12. Los parámetros demo/target/ts solo afectan al modo demo.

## 7. Verificación realizada

- Blender 4.5.17 con env_report de la skill core (versión, engines, FBX/glTF, Rigify, unidades).
- Inspección en Blender de huesos/acciones/dimensiones y parseo del JSON GLB final (clips correctos, sin mallas fantasma).
- Renders QA de personajes (soldier/xbot bien; michelle/rpm evidenciaron el fallo de retarget), arma y mapa (escalas corregidas).
- npm run build sin errores; preview HTTP 200 en /, /models/soldier.glb y /models/map-data.json.
- Chrome headless (SwiftShader): menú y demo con 0 errores tras corregir tres fallos reales (ids de botones ausentes en el mapa de elementos, campo ai.lastPos no inicializado, orientación del viewmodel). Capturas: selección de líder, HUD, disparo con fogonazo y munición descontada, muro Q con enfriamiento, bots en movimiento.
- Limitación honesta: con render por software el juego avanza a cámara lenta y no se observó el fin de partida a 15 bajas en headless; daño/muerte/reaparición/fin quedaron ejercitados parcialmente y revisados en código. En navegador real con GPU se cubre el resto.

## 8. Limitaciones y próximos pasos

- Multijugador con servidor autoritativo (p. ej. Colyseus) reutilizando el modelo de agentes.
- Personajes CC0 (Quaternius) para publicación comercial.
- Dificultad configurable, sensibilidad remapeable, minimapa.
- Más armas/modos (p. ej. capturar el capitolio) y soporte táctil opcional.

## 9. Aviso legal

Caricaturas satíricas ficticias de figuras públicas, sin afiliación ni respaldo. Kenney CC0; personajes según docs/CREDITOS.md. Sin material de Call of Duty ni de ninguna franquicia.
