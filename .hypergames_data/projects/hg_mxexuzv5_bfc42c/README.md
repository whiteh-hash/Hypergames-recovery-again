# Jungle Ruins Explorer

A visually rich 2D platformer created for Godot 4.7.

## Controls
- **A / Left Arrow / Touch Left**: Move Left
- **D / Right Arrow / Touch Right**: Move Right
- **Space / Up Arrow / Touch Jump**: Jump
- **R / Restart Button**: Restart Level

## Objective
1. Traverse the ancient mossy ruin platforms under a vivid jungle sunset.
2. Avoid deadly floor spike traps and hovering solar guardian drones.
3. Collect all 3 **Golden Sun-Disc Relics** hidden in the ruins.
4. Reach the activated **Ancient Temple Portal** to escape!

## Project Structure
- `scenes/main.tscn`: Main gameplay stage with terrain, hazards, drones, relics, and portal.
- `scenes/player.tscn`: Articulated 2D adventurer hero rig with procedural animation.
- `shaders/portal_glow.gdshader`: Dynamic glowing vortex shader for the exit portal.
- `tests/playtest.gd`: Automated test suite asserting hero rig, mechanics, win condition, and loss condition.
