extends Node3D

@onready var player: CharacterBody3D = $Player
@onready var portal: Area3D = $SanctuaryPortal
@onready var hud: CanvasLayer = $HUD
@onready var camera_rig: Node3D = $CameraRig

var relics_total: int = 5
var relics_found: int = 0

func _ready() -> void:
	if player:
		player.add_to_group("player")
		player.relic_collected.connect(_on_relic_collected)
	
	if portal:
		portal.portal_entered.connect(_on_portal_entered)
	
	if hud and player:
		hud.setup(player)

func _process(delta: float) -> void:
	if camera_rig and player:
		camera_rig.global_transform.origin = camera_rig.global_transform.origin.lerp(player.global_transform.origin, 10.0 * delta)

func _on_relic_collected(count: int, total: int) -> void:
	relics_found = count
	if relics_found >= relics_total:
		if portal:
			portal.set_active(true)

func _on_portal_entered() -> void:
	if hud:
		hud.show_win()
