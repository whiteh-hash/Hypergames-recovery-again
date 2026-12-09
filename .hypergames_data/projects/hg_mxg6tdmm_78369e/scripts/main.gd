extends Node3D

@export var initial_time: float = 30.0
@export var track_length: float = 400.0

var time_remaining: float = 30.0
var current_score: int = 0
var game_state: String = "PLAYING"

@onready var player: CharacterBody3D = $Player
@onready var camera_rig: Node3D = $CameraRig
@onready var hud: CanvasLayer = $HUD
@onready var finish_portal: Area3D = $FinishPortal

func _ready() -> void:
	time_remaining = initial_time
	current_score = 0
	game_state = "PLAYING"
	
	if player:
		player.connect("shield_changed", Callable(self, "_on_player_shield_changed"))
		player.connect("core_collected", Callable(self, "_on_player_core_collected"))
		player.connect("goal_reached", Callable(self, "_on_player_goal_reached"))
	
	if hud:
		hud.connect("restart_requested", Callable(self, "restart_game"))

func _process(delta: float) -> void:
	if game_state != "PLAYING":
		return
		
	time_remaining -= delta
	current_score += int(delta * 10.0)
	
	if hud and player:
		hud.update_hud(time_remaining, current_score, player.current_shield, player.max_shield)
		
	if camera_rig and player:
		var target_pos = player.global_position + Vector3(0, 3.2, 7.5)
		camera_rig.global_position = camera_rig.global_position.lerp(target_pos, delta * 8.0)
		
	if player and (player.current_shield <= 0.0 or time_remaining <= 0.0):
		trigger_game_over()

func _on_player_shield_changed(current: float, _max_val: float) -> void:
	if current <= 0.0 and game_state == "PLAYING":
		trigger_game_over()

func _on_player_core_collected(bonus_time: float, bonus_score: int) -> void:
	if game_state == "PLAYING":
		time_remaining += bonus_time
		current_score += bonus_score

func _on_player_goal_reached() -> void:
	if game_state == "PLAYING":
		game_state = "WIN"
		current_score += int(time_remaining * 100.0)
		if hud:
			hud.show_victory(current_score)

func trigger_game_over() -> void:
	if game_state == "PLAYING":
		game_state = "GAMEOVER"
		if player:
			player.is_active = false
		if hud:
			hud.show_game_over()

func restart_game() -> void:
	get_tree().reload_current_scene()
