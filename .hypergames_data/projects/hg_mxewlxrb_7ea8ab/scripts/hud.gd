class_name HUD
extends CanvasLayer

signal restart_requested

@onready var status_label: Label = $MarginContainer/VBoxContainer/StatusLabel
@onready var timer_label: Label = $MarginContainer/VBoxContainer/TimerLabel
@onready var restart_button: Button = $MarginContainer/VBoxContainer/RestartButton
@onready var touch_controls: Control = $TouchControls

@onready var btn_up: Button = $TouchControls/BtnUp
@onready var btn_down: Button = $TouchControls/BtnDown
@onready var btn_left: Button = $TouchControls/BtnLeft
@onready var btn_right: Button = $TouchControls/BtnRight

var player_ref: Player = null
var elapsed_time: float = 0.0
var timer_running: bool = true

func _ready() -> void:
	restart_button.pressed.connect(_on_restart_pressed)

func setup(player: Player) -> void:
	player_ref = player

func _process(delta: float) -> void:
	if timer_running:
		elapsed_time += delta
		timer_label.text = "Tiempo: %.2fs" % elapsed_time
	
	_update_touch_vector()

func _update_touch_vector() -> void:
	if player_ref == null:
		return
	var touch_dir := Vector2.ZERO
	if btn_up.is_pressed():
		touch_dir.y -= 1.0
	if btn_down.is_pressed():
		touch_dir.y += 1.0
	if btn_left.is_pressed():
		touch_dir.x -= 1.0
	if btn_right.is_pressed():
		touch_dir.x += 1.0
	player_ref.touch_vector = touch_dir

func set_status(text: String, color: Color) -> void:
	status_label.text = text
	status_label.add_theme_color_override("font_color", color)

func stop_timer() -> void:
	timer_running = false

func reset_hud() -> void:
	elapsed_time = 0.0
	timer_running = true
	status_label.text = "Evita obstáculos y llega a la meta!"
	status_label.add_theme_color_override("font_color", Color.WHITE)

func _on_restart_pressed() -> void:
	restart_requested.emit()
