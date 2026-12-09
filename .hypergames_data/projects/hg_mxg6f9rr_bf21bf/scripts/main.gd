extends Node3D

@onready var player = $Player
@onready var hud = $HUD
@onready var portal = $Portal

func _ready() -> void:
	if player:
		player.add_to_group("player")
		player.health_changed.connect(_on_player_health_changed)
		player.crystal_collected.connect(_on_player_crystal_collected)
		player.died.connect(_on_player_died)

	if hud:
		hud.restart_requested.connect(_on_restart_requested)

	if portal:
		portal.player_won.connect(_on_player_won)

	if hud:
		hud.update_crystals(0, 5)

func _on_player_health_changed(current: int, max_hp: int) -> void:
	if hud:
		hud.update_health(current, max_hp)

func _on_player_crystal_collected(total: int) -> void:
	if hud:
		hud.update_crystals(total, 5)
	if portal:
		portal.on_crystal_collected(total)

func _on_player_died() -> void:
	if hud:
		hud.show_game_over()

func _on_player_won() -> void:
	if hud:
		hud.show_victory()

func _on_restart_requested() -> void:
	get_tree().reload_current_scene()
