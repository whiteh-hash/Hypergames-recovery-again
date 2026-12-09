# Alpine Citadel Explorer 3D

A 3D third-person action-adventure game built in Godot 4 set in an ancient high-altitude alpine citadel illuminated by clear mountain daylight.

## Gameplay & Controls
- **W / S / A / D**: Move explorer forward, backward, left, right
- **Spacebar**: Jump across gap bridges and platform ledges
- **Touch Controls**: Directional DPAD and Jump button for mobile screens

## Core Objective
Explore the sunlit stone courtyards, bridges, and pillar terraces to collect 5 Golden Relics. Avoid patrolling Sentinel Golems. Once all 5 relics are gathered, head to the summit altar to enter the unsealed Sanctuary Portal!

## Project File Structure
- `scenes/main.tscn`: Main 3D world containing ProceduralSky, DirectionalLight3D, alpine platforms, bridges, trees, and entity spawns.
- `scenes/player.tscn`: Multi-mesh articulated explorer character model with dust particle trail.
- `scenes/golem.tscn`: Patrolling Sentinel Golem hazard entity.
- `scenes/relic.tscn`: Floating golden relic collectible with particle sparkle emissions.
- `scenes/portal.tscn`: Spatial shader-powered Sanctuary Goal Portal.
- `scenes/torch.tscn`: Torch brazier node with flickering amber OmniLight3D.
- `scenes/hud.tscn`: Dynamic UI overlay with objective banner, health bar, relic tracker, and touch controls.
- `shaders/portal.gdshader`: Spatial shader rendering energetic swirling portal surfaces.
- `tests/playtest.gd`: Automated SceneTree test suite verifying logic and state integrity.
