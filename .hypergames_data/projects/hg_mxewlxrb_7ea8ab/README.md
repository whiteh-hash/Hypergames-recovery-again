# Obstacle Dash 2D

Juego 2D desarrollado en Godot 4.7 donde el objetivo es guiar al personaje hasta la meta esquivando obstáculos.

## Controles
- **Teclado:** WASD o Flechas de Dirección
- **Táctil:** Botones direccionales en pantalla (▲ ▼ ◄ ►)
- **Reiniciar:** Tecla R o botón 'Reiniciar' en el HUD

## Estructura del Proyecto
- `scenes/main.tscn`: Escena principal con límites, spawn, obstáculos, meta y HUD.
- `scenes/player.tscn`: Personaje jugable en 2D.
- `scenes/obstacle.tscn`: Obstáculo dinámico en movimiento.
- `scenes/goal.tscn`: Zona final para ganar.
- `scenes/hud.tscn`: Interfaz de usuario con temporizador, estados y controles táctiles.
- `tests/playtest.gd`: Script de prueba automatizada.
