extends CanvasLayer

signal restart_requested

@onready var time_label: Label = $Control/Header/TimeValue
@onready var score_label: Label = $Control/Header/ScoreValue
@onready var shield_bar: ProgressBar = $Control/Header/ShieldBar
@onready var game_over_panel: Control = $Control/GameOverPanel
@onready var victory_panel: Control = $Control/VictoryPanel
@onready var final_score_label: Label = $Control/VictoryPanel/FinalScoreLabel

func _ready() -> void:
	game_over_panel.hide()
	victory_panel.hide()

func update_hud(time_left: float, score: int, shield: float, max_shield: float) -> void:
	if time_label:
		time_label.text = "%04.1fs" % max(0.0, time_left)
	if score_label:
		score_label.text = "%06d" % score
	if shield_bar:
		shield_bar.max_value = max_shield
		shield_bar.value = shield

func show_game_over() -> void:
	game_over_panel.show()

func show_victory(final_score: int) -> void:
	if final_score_label:
		final_score_label.text = "FINAL SCORE: %d" % final_score
	victory_panel.show()

func _on_left_down() -> void:
	Input.action_press("move_left")

func _on_left_up() -> void:
	Input.action_release("move_left")

func _on_right_down() -> void:
	Input.action_press("move_right")

func _on_right_up() -> void:
	Input.action_release("move_right")

func _on_boost_down() -> void:
	Input.action_press("boost")

func _on_boost_up() -> void:
	Input.action_release("boost")

func _on_restart_pressed() -> void:
	emit_signal("restart_requested")
