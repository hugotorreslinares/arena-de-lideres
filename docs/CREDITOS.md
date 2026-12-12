# Créditos y licencias

Este proyecto usa solo assets gratuitos. Detalle por fuente:

## Modelos 3D de entorno y armas (Kenney, CC0)

Licencia CC0 1.0: uso comercial y redistribución libres, incluso en juegos cerrados. Fuente: kenney.nl.

- City Kit (Commercial): edificios del anillo urbano y del capitolio.
- City Kit (Roads): barreras de obra, contenedores, postes y conos.
- Blaster Kit: rifle blaster-e (arma del jugador y de los bots) y cajas de cobertura.
- Conversión: los FBX de Kenney se importaron y exportaron a GLB con Blender (ver Documentación, pipeline de assets).

## Personajes base (ejemplos oficiales de three.js)

- Soldier.glb y Xbot.glb servidos desde threejs.org/examples/models/gltf.
- El repositorio three.js es MIT. Los modelos Soldier/Xbot provienen originalmente de Mixamo (carpeta de ejemplos webgl_animation_skinning_morph): su uso en este prototipo es aplicar material de personaje dentro del juego; su redistribución como assets sueltos está restringida por términos de Mixamo. Para una publicación comercial conviene sustituirlos por personajes CC0 equivalentes (packs de Quaternius, también CC0) — el pipeline Blender queda documentado para hacerlo en minutos.

## Texturas de partículas (Kenney, CC0)

- Particle Pack: sprites de destellos, fogonazos y explosiones de poder.

## Sonidos (Kenney, CC0)

- Impact Sounds: pasos sobre hormigón (ogg).
- Disparos, impactos, recargas y poderes: sintetizados con WebAudio (sin samples) para no depender de librerías de sonidos de armas de terceros ni copiar audio de ningún juego comercial.

## Software

- three.js (MIT): render WebGL, GLTFLoader, SkeletonUtils, AnimationMixer.
- Vite (MIT): build y servidor de desarrollo.
- Blender 4.5.17 LTS (GPL, herramienta de autoría; no se distribuye con el juego).
