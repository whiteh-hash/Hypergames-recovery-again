class_name MainGame
extends Node2D

@onready var player: Player = $Player
@onready var hud: HUD = $HUD
@onready var spawn_point: Marker2D = $SpawnPoint

var game_state: String = "PLAYING"

func _ready() -> void:
	hud.setup(player)
	hud.restart_requested.connect(restart_game)
	player.died.connect(_on_player_died)
	player.reached_goal.connect(_on_player_win)
	restart_game()

func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("restart"):
		restart_game()

func _on_player_died() -> void:
	game_state = "LOST"
	hud.stop_timer()
	hud.set_status("¡HAS PERDIDO! Pulsa Reiniciar", Color(1.0, 0.3, 0.3))

func _on_player_win() -> void:
	game_state = "WON"
	hud.stop_timer()
	hud.set_status("¡VICTORIA! ¡Llegaste a la meta!", Color(0.3, 1.0, 0.4))

func restart_game() -> void:
	game_state = "PLAYING"
	player.reset(spawn_point.global_position)
	hud.reset_hud()
