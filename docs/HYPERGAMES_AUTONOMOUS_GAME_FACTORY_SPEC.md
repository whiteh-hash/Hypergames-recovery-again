# HyperGames Studio — Visión de producto, arquitectura objetivo y brecha de capacidades

> **Documento rector para todos los agentes que trabajen en HyperGames Studio.**
>
> Estado: visión y requisitos consolidados; no significa que todas estas capacidades estén implementadas.
> Plataforma prioritaria: Android.
> Principio estratégico: autonomía primero; dependencias externas solo como último recurso justificado.

## 1. Propósito

HyperGames no debe quedarse en un asistente que escribe código de videojuegos ni en un generador de escenas basadas en plantillas. El objetivo es construir una **fábrica autónoma de videojuegos**: recibe una descripción, interpreta el proyecto, diseña el juego, produce o construye sus recursos, implementa sistemas, integra todo, prueba el resultado, detecta defectos, repara y entrega un juego ejecutable.

El usuario interactúa principalmente mediante un Prompt. No se busca convertir la experiencia del usuario en un editor manual de escenas. Las herramientas de edición, motores y programas 3D pueden utilizarse internamente como instrumentos de producción controlados por los agentes.

La calidad debe abarcar simultáneamente:
- calidad visual y dirección artística;
- calidad de diseño y jugabilidad;
- calidad técnica, estabilidad y rendimiento;
- coherencia entre todos los sistemas;
- capacidad de verificar que el juego realmente funciona.

Un juego visualmente atractivo pero injugable no es un resultado aceptable. Un proyecto que compila pero no implementa lo solicitado tampoco.

## 2. Principios no negociables

1. **Auditar antes de modificar.** Leer la arquitectura y reutilizar lo que funciona. No reiniciar el proyecto ni eliminar módulos sin justificación.
2. **Autonomía primero.** Priorizar algoritmos, herramientas y generación procedural internas para crear modelos, personajes, escenarios, materiales, shaders, animaciones y otros recursos.
3. **No confundir biblioteca con creación.** Descargar o seleccionar un asset existente puede complementar el sistema, pero no demuestra que HyperGames sepa crear ese tipo de recurso.
4. **Dependencias externas como último recurso.** Si una capacidad no puede resolverse razonablemente de forma interna, investigar primero alternativas gratuitas, sin límites de uso relevantes y con licencias compatibles. Verificar condiciones reales. No consumir créditos ni realizar pagos sin autorización expresa.
5. **Sin capacidades ficticias.** No declarar una función implementada porque exista un archivo, un botón, un prompt o una demo aislada.
6. **Pruebas de comportamiento.** Verificar el resultado dentro del motor y, cuando corresponda, en dispositivo Android.
7. **Calidad específica del proyecto.** No imponer un personaje, género, estilo visual, conjunto de controles o plantilla universal.
8. **Diseño dirigido por especificación.** Todos los agentes comparten una especificación del juego, contratos de recursos y criterios de aceptación.
9. **Trazabilidad.** Registrar origen, configuración, licencia, versión y validación de cada recurso y artefacto.
10. **Seguridad.** Proteger claves, archivos, procesos de ejecución, rutas y operaciones de exportación.

## 3. Estado conocido del proyecto: qué existe y qué no está demostrado

Esta sección separa evidencia de implementación de evidencia de calidad. Debe actualizarse cuando cambie el código.

### 3.1 Base técnica documentada

El README de `backend/` describe una ruta Python de generación que:
- recibe un Prompt;
- utiliza `providers.py` para conectar con un proveedor LLM configurado;
- utiliza `godot_agent.py` para solicitar un manifiesto con el árbol de archivos;
- valida rutas, límites, estructura Godot, escena principal, GDScript, playtest y preset Android ARM64;
- escribe los archivos generados por el modelo, sin sustituirlos por una plantilla;
- ejecuta importación, escena y `tests/playtest.gd` con Godot;
- permite un ciclo de reparación basado en diagnósticos;
- empaqueta el proyecto y puede intentar exportar APK si está instalada la cadena correspondiente.

El README documenta además módulos para sondeo de Godot, proveedores, trabajos, verificación, artefactos, exportación, política de prompts y errores tipados.

**Importante:** lo anterior es arquitectura descrita por la documentación del backend. No debe confundirse con una validación completa de generación creativa autónoma.

### 3.2 Evidencia y limitaciones conocidas

- Las pruebas con fixtures simulan respuestas del LLM.
- La prueba de Godot real descrita en el backend utiliza un manifiesto fijo de fixture. Demuestra importación/ejecución de ese proyecto de prueba, no que un proveedor real pueda diseñar creativamente videojuegos.
- El criterio de aceptación creativa documentado exige al menos dos prompts sustancialmente distintos que produzcan proyectos realmente distintos y que superen pruebas de las mecánicas solicitadas. Esa evidencia está pendiente según el README del backend.
- Se han identificado dos rutas históricas/activas en el repositorio: una ruta Python en `backend/` y módulos TypeScript en `server/`. Su relación, autoridad y solapamiento deben auditarse; no asumir que están unificadas.
- La inspección estática del ZIP de **Solstice Ruin 3D** encontró una escena 3D Godot, personaje procedural con esqueleto creado por script, controlador de movimiento, cámara en tercera persona, controles táctiles, shaders, sonidos y escenas de juego.
- En ese ZIP, el GLB del personaje contenía geometría pero no skins ni animaciones glTF, y no estaba referenciado por las escenas según el manifiesto inspeccionado. El personaje activo se construía mediante el rig procedural de Godot.
- El juego de muestra implementaba movimiento, salto, linterna, reliquias y portal. No declaraba enemigos, cuerpos rígidos dinámicos ni objetos destructibles.
- Los scripts `tests/hypergames_qa.gd` y `tests/playtest.gd` del ZIP inspeccionado eran idénticos. La prueba no demostraba el ciclo completo de victoria recogiendo todas las reliquias y activando el portal.
- El ZIP inspeccionado no contenía APK/AAB/EXE.
- La inspección del ZIP fue estática. No se debe afirmar que ese ZIP se ejecutó correctamente en un dispositivo o motor a partir de esa inspección.

### 3.3 Discrepancia documental que debe resolverse

En la inspección actual de la rama principal, el `README.md` raíz contiene texto de plantilla de AI Studio y una referencia a `GEMINI_API_KEY`, mientras que anteriormente se había informado de una limpieza del README. Verificar el historial y el estado actual antes de editarlo. No asumir que un cambio anterior sigue presente.

### 3.4 Etiquetas de estado obligatorias

Cada capacidad de este documento debe etiquetarse en el futuro como una de estas:
- **No implementada:** no existe implementación funcional conocida.
- **Prototipo:** existe una primera implementación, pero no cumple el criterio completo.
- **Implementada, no verificada:** hay código, pero falta evidencia reproducible.
- **Verificada:** pasó pruebas relevantes y reproducibles.
- **Limitada:** funciona bajo restricciones explícitas.
- **Bloqueada:** depende de una decisión, herramienta o limitación identificada.

No elevar el estado por la mera existencia de archivos.

## 4. Arquitectura objetivo: departamentos y sistemas de producción

Los nombres siguientes describen responsabilidades objetivo, no necesariamente agentes separados como procesos LLM. Pueden implementarse como módulos, servicios, herramientas o agentes coordinados. Evitar multiplicar agentes sin necesidad: cada responsabilidad debe tener contratos, entradas, salidas y pruebas.

### A. Director de producción y orquestador

Responsable de:
- interpretar el Prompt y resolver ambigüedades relevantes;
- identificar género, perspectiva, plataforma, estilo, alcance y público;
- convertir el pedido en un Game Design Document y una especificación técnica estructurada;
- dividir el proyecto en tareas y dependencias;
- asignar trabajo a especialistas;
- mantener un estado global del proyecto;
- controlar presupuesto de tiempo, memoria, llamadas y recursos;
- integrar entregas y bloquear integraciones incompatibles;
- comunicar avances y limitaciones con honestidad.

Debe mantener una única fuente de verdad para requisitos, decisiones y criterios de aceptación.

### B. Diseño de juego y sistemas de gameplay

Debe producir:
- bucle principal de juego;
- objetivos, reglas, progresión y condiciones de victoria/derrota;
- mecánicas, habilidades, combate, exploración, economía e inventario cuando proceda;
- niveles de dificultad, balance y ritmo;
- diseño de niveles y encuentros;
- comportamiento de NPC y enemigos;
- tutorial y onboarding;
- accesibilidad y opciones de dificultad cuando corresponda.

No imponer mecánicas que el Prompt no solicita.

### C. Producción de personajes y criaturas

Capacidad objetivo para crear personajes propios:
- concepto visual y hojas de referencia;
- proporciones y anatomía coherentes con el estilo;
- rostro, cabello, ropa, calzado, accesorios y equipamiento;
- malla, topología y nivel de detalle apropiados;
- UVs, materiales y texturas;
- esqueleto, skinning y pesos de deformación;
- rigging corporal y facial cuando sea necesario;
- variantes y personalización;
- validación de deformaciones y rendimiento.

No considerar terminado un personaje solo por generar una silueta o primitivas geométricas.

### D. Producción de animación

Debe cubrir:
- locomoción y cambios de dirección;
- salto, caída, aterrizaje y equilibrio;
- combate, herramientas, objetos e interacciones;
- animaciones contextuales y cinemáticas;
- expresiones faciales cuando proceda;
- retargeting entre esqueletos compatibles;
- blending, state machines, root motion cuando sea adecuado;
- sincronización con eventos de gameplay;
- validación de pies, articulaciones, deformaciones y transiciones.

La solución puede combinar animación procedural, sistemas de rigs, herramientas de código abierto y recursos generados internamente.

### E. Producción de mundos, niveles y escenarios

Debe construir:
- terrenos, biomas y topografía;
- arquitectura exterior e interior;
- estructuras, caminos, vegetación y distribución de objetos;
- composición, escala, navegación y landmarks;
- iluminación ambiental y condiciones climáticas;
- interiores modulares y generación de niveles;
- streaming, sectores y niveles de detalle cuando sean necesarios;
- navegación y rutas de NPC;
- colisiones y límites del mundo.

Debe producir mundos coherentes y navegables, no solo escenas visualmente llenas.

### F. Sistema de objetos, props y equipamiento

Crear armas, herramientas, vehículos, muebles, mecanismos, coleccionables, puertas, dispositivos y objetos interactivos. Incluir variantes, puntos de anclaje, materiales, colisiones, estados, animaciones e integración con inventario o gameplay.

### G. Sistema de materiales, texturas y shaders

Construir una **biblioteca inteligente interna de shaders** y un flujo de creación:
- catálogo por categorías, etiquetas, parámetros y compatibilidad;
- shaders de agua, terreno, piedra, madera, metal, piel, vegetación, cielo, atmósfera, partículas y efectos;
- materiales PBR cuando sean adecuados;
- texturas, normal maps, roughness, metallic, AO y mapas auxiliares;
- generación procedural de materiales y texturas;
- composición de shaders compatibles;
- generación y modificación de shaders a partir de especificaciones;
- presets por estilo visual y plataforma;
- vista previa, pruebas A/B y captura de resultados;
- validación de errores, artefactos visuales, coste de GPU y compatibilidad;
- versionado, documentación y reutilización entre proyectos.

La biblioteca es una herramienta interna de producción, no una dependencia de una tienda externa. Los shaders creados y verificados pueden convertirse en activos reutilizables de HyperGames.

Los shaders no sustituyen geometría, iluminación, texturas ni dirección artística. El realismo o estilo final depende de la combinación de todos esos factores.

### H. Sistema de iluminación, cámara y renderizado

Responsable de:
- iluminación estática y dinámica;
- sombras, reflejos, iluminación indirecta y exposición;
- niebla, atmósfera, cielo y clima;
- cámaras por género y lenguaje cinematográfico;
- postprocesado y efectos;
- selección de renderer y ajustes según plataforma;
- escalabilidad de calidad y presupuesto gráfico.

Debe equilibrar calidad y rendimiento en Android.

### I. Sistema de física, colisiones e interacción

Debe gestionar:
- cuerpos estáticos, cinemáticos y rígidos;
- colisiones, capas y máscaras;
- gravedad, saltos y movimiento;
- articulaciones, restricciones y ragdolls si se requieren;
- vehículos y superficies;
- destrucción y objetos dinámicos cuando corresponda;
- interacción entre personaje, mundo y objetos;
- detección de impactos y respuesta física;
- pruebas de estabilidad, tunneling, jitter y comportamiento extremo.

Utilizar las capacidades del motor en vez de recrear innecesariamente un motor físico propio.

### J. Agente de controles y accesibilidad

Diseñar controles adecuados para cada juego y plataforma a partir de sus mecánicas:
- teclado/ratón, mando y pantalla táctil;
- joystick, cámara, botones contextuales, gestos y zonas de interacción;
- esquemas específicos para aventura, plataformas, carreras, estrategia, disparos y otros géneros;
- sensibilidad, dead zones, reasignación y tamaños;
- ergonomía de pulgares en Android;
- controles adaptativos y contextuales;
- soporte de pausa, navegación de menús y accesibilidad;
- pruebas automatizadas de entradas y pruebas de usabilidad.

No mostrar controles para acciones inexistentes. No reutilizar un layout universal sin analizar el juego.

### K. Sistema de interfaz, HUD y menús adaptativos

Crear solo las interfaces que el juego necesite:
- menú principal y selección de partida;
- HUD contextual;
- pausa, ajustes, audio y gráficos;
- inventario, mapa, misiones, habilidades y equipamiento;
- diálogo, tutorial y notificaciones;
- victoria, derrota, créditos y reinicio;
- navegación por táctil, mando y teclado;
- escalado, legibilidad, safe areas y localización.

Todos los botones y elementos interactivos deben estar conectados a funciones reales. El estilo de UI debe respetar la dirección artística del juego.

### L. Audio y diseño sonoro

Capacidad objetivo para:
- música y ambientes;
- pasos, impactos, interfaz y acciones;
- audio espacial y mezcla;
- variaciones contextuales;
- sincronización con animaciones y eventos;
- voz y diálogos cuando proceda;
- control de volumen, buses y rendimiento.

Registrar procedencia y licencias de recursos de audio.

### M. NPC, enemigos y comportamiento inteligente

Debe crear comportamientos apropiados al juego:
- máquinas de estados y árboles de comportamiento;
- navegación, percepción y toma de decisiones;
- aliados, enemigos, comerciantes y criaturas;
- rutinas, reacciones, combate y cooperación;
- escalado de dificultad y límites de rendimiento.

No añadir enemigos o IA de NPC a juegos que no los necesiten.

### N. Narrativa, misiones y contenido

Crear diálogos, misiones, eventos, objetivos, tutoriales, lore y progresión cuando el proyecto lo requiera. Mantener consistencia narrativa y evitar contradicciones con el estado del juego.

### O. Integración, compilación y gestión de proyecto

Debe:
- mantener contratos entre escenas, scripts, recursos y sistemas;
- resolver referencias, dependencias y conflictos;
- importar y validar recursos;
- controlar estructura, nombres y convenciones;
- gestionar versiones y checkpoints;
- ejecutar compilación/importación;
- producir artefactos reproducibles;
- conservar logs y diagnósticos por generación.

### P. QA funcional, visual y de jugabilidad

No limitarse a comprobar que el motor arranca. Debe verificar:
- requisitos del Prompt;
- flujo principal de juego de principio a fin;
- objetivos, progreso y victoria/derrota;
- controles en todos los dispositivos previstos;
- animaciones, colisiones e interacciones;
- navegación y comportamiento de NPC;
- UI y accesibilidad;
- rendimiento, memoria, carga y estabilidad;
- errores visuales, clipping, materiales ausentes y cámara;
- guardado/carga cuando exista;
- exportación y ejecución en Android.

Crear pruebas específicas por proyecto y pruebas de regresión para sistemas reutilizables. Una prueba debe fallar cuando una mecánica requerida no funciona.

### Q. Agente de diagnóstico y reparación

Debe priorizar fallos por severidad, reproducirlos, encontrar causa raíz, aplicar cambios acotados y volver a ejecutar pruebas. Mantener historial de cambios y evitar reparaciones que oculten errores o alteren silenciosamente el diseño solicitado.

### R. Optimización, plataforma y entrega

Preparar perfiles de calidad y rendimiento, LOD, culling, batching, compresión, texturas, memoria, carga, shaders y configuración de Android. Verificar exportación real y compatibilidad con dispositivos. APK generado no equivale a APK instalado y probado.

### S. Guardado, persistencia y servicios de juego

Cuando el género lo requiera, incluir:
- partidas guardadas y checkpoints;
- inventario y progreso persistente;
- configuración del jugador;
- sistemas de datos y migraciones;
- modo offline y recuperación ante interrupciones;
- multijugador solo cuando esté solicitado, con arquitectura de red, sincronización, autoridad y pruebas específicas.

### T. Herramientas internas y automatización

Los agentes deben disponer de herramientas reales para crear, inspeccionar, ejecutar, capturar, comparar y modificar proyectos. Evaluar Godot, Blender y herramientas de código abierto automatizables como instrumentos internos. El usuario no necesita manipular manualmente esas herramientas.

## 5. Ciclo de producción obligatorio

1. Interpretar Prompt y registrar requisitos.
2. Crear especificación de juego y criterios de aceptación.
3. Planificar tareas, dependencias y riesgos.
4. Definir dirección artística y diseño de gameplay.
5. Producir recursos y sistemas especializados.
6. Integrar continuamente en el proyecto.
7. Importar y ejecutar en el motor.
8. Probar mecánicas y recorrido completo.
9. Inspeccionar visualmente el resultado.
10. Diagnosticar y reparar.
11. Optimizar para la plataforma.
12. Exportar y verificar el artefacto.
13. Entregar informe con evidencia, limitaciones y estado.

Los ciclos de integración deben ser pequeños. No esperar al final para descubrir que modelos, rigs, controles, shaders o escenas son incompatibles.

## 6. Contratos de recursos y trazabilidad

Cada recurso debería registrar, según corresponda:
- identificador y tipo;
- proyecto y sistema que lo solicitó;
- método de creación: procedural, manual, generado por modelo o importado;
- archivos fuente y derivados;
- formato, dimensiones, polígonos, materiales y dependencias;
- rig, skeleton y animaciones relacionadas;
- licencia, autor y procedencia si es externo;
- compatibilidad con motor y renderer;
- coste de memoria/GPU estimado;
- estado de importación y validación;
- pruebas asociadas y versión.

Los recursos deben ser reutilizables sin crear dependencias ocultas entre proyectos.

## 7. Estrategia de autonomía

La prioridad es que HyperGames cree sus propios recursos y sistemas. No integrar automáticamente APIs comerciales de Text-to-3D, Image-to-3D ni servicios que consuman créditos.

Orden de decisión:
1. Resolver con herramientas y algoritmos internos.
2. Mejorar el método procedural o el pipeline existente.
3. Investigar herramientas de código abierto que puedan ejecutarse localmente y automatizarse.
4. Solo si sigue existiendo una limitación real, evaluar fuentes externas gratuitas, sin límites relevantes y con licencias adecuadas.
5. Cualquier gasto, crédito de pago o dependencia comercial requiere autorización explícita.

El uso de Godot, Blender u otras herramientas abiertas como infraestructura interna no contradice la autonomía del producto. La autonomía significa que HyperGames dirige y ejecuta su producción sin depender de un proveedor de generación externo para cada recurso.

## 8. Criterios de calidad

Cada sistema debe tener criterios verificables. Ejemplos:

- Personaje: topología y deformación aceptables, materiales visibles, rig válido, animaciones reproducibles.
- Escenario: escala coherente, navegación, colisiones, composición y rendimiento.
- Shader: compila, funciona en el renderer objetivo, tiene parámetros documentados y no supera el presupuesto acordado.
- Controles: todas las acciones requeridas tienen entrada y respuesta; no hay controles muertos.
- Menús: navegación completa y acciones reales.
- Gameplay: el objetivo principal puede completarse mediante entradas reales.
- Android: ejecución, controles, memoria y rendimiento comprobados en el perfil objetivo.

La calidad visual debe evaluarse con capturas reproducibles del mismo proyecto y configuración, no con imágenes promocionales desconectadas del juego ejecutable.

## 9. Fases recomendadas

### Fase 0 — Auditoría y unificación de la verdad técnica
- Auditar rutas Python y TypeScript.
- Identificar cuál es el pipeline de producción activo y evitar duplicación.
- Inventariar herramientas, pruebas y capacidades reales.
- Establecer contratos comunes, registro de capacidades y métricas.
- Corregir documentación contradictoria.

### Fase 1 — Núcleo de producción verificable
- Orquestación por especificación.
- Contratos de recursos y escenas.
- Integración incremental.
- QA de gameplay completo.
- Diagnóstico y reparación reproducibles.

### Fase 2 — Producción visual autónoma
- Pipeline procedural de geometría, materiales y texturas.
- Personajes, rigs y animación.
- Escenarios y props.
- Biblioteca inteligente y generador de shaders.
- Vista previa y evaluación visual.

### Fase 3 — Sistemas de juego completos
- Física e interacción.
- NPC y gameplay.
- Agente de controles adaptativos.
- UI, HUD y menús adaptativos.
- Audio, narrativa y persistencia según el género.

### Fase 4 — Calidad, optimización y Android
- Perfiles de calidad.
- Pruebas en dispositivos.
- Rendimiento y memoria.
- Exportación e instalación verificadas.

### Fase 5 — Prueba de generalidad
Generar varios juegos sustancialmente diferentes a partir de prompts distintos. No aceptar variaciones cosméticas de la misma plantilla. Cada juego debe demostrar mecánicas, recursos, estructura, interfaz y pruebas apropiadas a su género.

## 10. Primeras pruebas de aceptación

1. Generar un juego de aventura 3D con personaje, mundo, animación, controles táctiles, HUD y objetivo completables.
2. Generar un juego de otro género que requiera controles y UI diferentes.
3. Comparar proyectos para demostrar que no son la misma plantilla con cambios de nombre o color.
4. Verificar que los recursos se crean o procesan mediante el pipeline autónomo y que su procedencia está registrada.
5. Ejecutar ambos juegos en Godot y verificar el ciclo de juego solicitado.
6. Medir rendimiento y verificar exportación Android cuando la infraestructura esté disponible.

## 11. Instrucciones a cualquier agente que lea este documento

- Este documento define la visión y los requisitos objetivo; no es prueba de que estén implementados.
- Antes de programar, inspecciona el estado real del repositorio y actualiza tu mapa de capacidades con rutas de archivos y pruebas.
- No marques una capacidad como verificada sin evidencia reproducible.
- No reemplaces sistemas funcionales por mocks o plantillas.
- No construyas todos los departamentos de una vez. Prioriza dependencias y entrega incrementos completos.
- No añadas servicios externos ni consumas créditos sin autorización.
- No conviertas Solstice Ruin 3D en plantilla universal. Es una muestra de evaluación, no el molde de todos los juegos.
- Mantén Android como prioridad actual, sin cerrar la arquitectura a otras plataformas.
- Informa claramente qué está implementado, qué está probado, qué falta y cuál es el siguiente incremento técnico.

## 12. Registro vivo de capacidades

Este documento debe evolucionar junto al código. En cada cambio significativo, actualizar una tabla de estado con:
- capacidad;
- estado (No implementada / Prototipo / Implementada, no verificada / Verificada / Limitada / Bloqueada);
- rutas y módulos responsables;
- pruebas que la respaldan;
- evidencia y fecha;
- limitaciones conocidas;
- siguiente paso.

**Meta final:** que HyperGames transforme un Prompt en un videojuego completo y coherente, con recursos y sistemas producidos, integrados, probados y optimizados de forma autónoma. La visión no se considera alcanzada hasta demostrarla con juegos distintos y ejecutables.
