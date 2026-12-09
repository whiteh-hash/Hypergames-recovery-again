# Aether Explorer: Basalt Islands 3D

An immersive 3D third-person platformer built in Godot 4 (Node3D, CharacterBody3D).

## World & Lore
Explore an ethereal floating basalt sanctuary suspended over a dense sea of volumetric clouds. Golden twilight bathes hexagonal spires containing ancient alien relic technology.

## Objective & Gameplay Mechanics
- **Controls**: WASD / Arrow Keys for movement, Spacebar to Jump / Double-Jump.
- **Collectibles**: Gather all 5 Aetheric Energy Crystals floating across the basalt spires.
- **Hazards**: Avoid patrolling Sentinel Drones casting red searchlights, and take care not to fall into the abyss below.
- **Goal**: Charging all 5 crystals activates the ancient spatial portal shader at the summit. Reach it to complete the mission!

## Architecture Map
- `scenes/main.tscn`: Root 3D world with WorldEnvironment, ProceduralSkyMaterial, DirectionalLight3D, platform geometry, player spawn, crystals, drones, portal, and HUD.
- `scenes/player.tscn`: Articulated 3D CharacterBody3D hero with multi-part rig and thruster particle effects.
- `scenes/crystal.tscn`: Rotating glowing crystal Area3D.
- `scenes/drone.tscn`: Patrolling guardian drone with searchlight and hit trigger.
- `scenes/portal.tscn`: Extraction altar using custom `shaders/portal.gdshader`.
- `scenes/hud.tscn`: CanvasLayer overlay with health bar, crystal counters, and mobile touch buttons.
- `tests/playtest.gd`: Deterministic SceneTree headless validation script.
