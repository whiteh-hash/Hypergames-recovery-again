extends Node2D

@onready var player: Player = $Player
@onready var portal: Area2D = $Portal
@onready var hud: CanvasLayer = $HUD
@onready var camera: Camera2D = $Camera2D

func _ready() -> void:
	player.health_changed.connect(_on_player_health_changed)
	player.relic_collected.connect(_on_player_relic_collected)
	player.died.connect(_on_player_died)
	portal.game_won.connect(_on_game_won)
	hud.restart_requested.connect(restart_game)
	
	hud.update_health(player.health)
	hud.update_relics(player.relics)

func _process(_delta: float) -> void:
	if player and is_instance_valid(player):
		camera.global_position.x = lerp(camera.global_position.x, player.global_position.x, 0.1)
		camera.global_position.y = lerp(camera.global_position.y, clampf(player.global_position.y, 200.0, 450.0), 0.1)
	
	if Input.is_action_just_pressed("restart"):
		restart_game()

func _on_player_health_changed(hp: int) -> void:
	hud.update_health(hp)

func _on_player_relic_collected(count: int) -> void:
	hud.update_relics(count)
	portal.update_status(count)

func _on_player_died() -> void:
	hud.show_game_over()

func _on_game_won() -> void:
	hud.show_victory()

func restart_game() -> void:
	get_tree().reload_current_scene()
