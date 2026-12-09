extends CanvasLayer

signal restart_requested

@onready var relic_label: Label = $MarginContainer/VBoxContainer/TopRow/RelicLabel
@onready var health_bar: ProgressBar = $MarginContainer/VBoxContainer/TopRow/HealthBar
@onready var objective_label: Label = $MarginContainer/VBoxContainer/ObjectiveLabel
@onready var win_panel: PanelContainer = $WinPanel
@onready var lose_panel: PanelContainer = $LosePanel
@onready var win_restart_btn: Button = $WinPanel/VBox/WinRestartBtn
@onready var lose_restart_btn: Button = $LosePanel/VBox/LoseRestartBtn

@onready var btn_up: Button = $TouchControls/BtnUp
@onready var btn_down: Button = $TouchControls/BtnDown
@onready var btn_left: Button = $TouchControls/BtnLeft
@onready var btn_right: Button = $TouchControls/BtnRight
@onready var btn_jump: Button = $TouchControls/BtnJump

var player_ref: CharacterBody3D = null

func _ready() -> void:
	win_panel.visible = false
	lose_panel.visible = false
	win_restart_btn.pressed.connect(_on_restart)
	lose_restart_btn.pressed.connect(_on_restart)
	_setup_touch_buttons()

func setup(player: CharacterBody3D) -> void:
	player_ref = player
	player_ref.health_changed.connect(update_health)
	player_ref.relic_collected.connect(update_relics)
	player_ref.player_died.connect(show_loss)
	update_health(player_ref.health, player_ref.max_health)
	update_relics(0, player_ref.total_relics)

func update_health(current: float, max_h: float) -> void:
	if health_bar:
		health_bar.max_value = max_h
		health_bar.value = current

func update_relics(count: int, total: int) -> void:
	if relic_label:
		relic_label.text = "Relics: " + str(count) + " / " + str(total)
	if objective_label:
		if count >= total:
			objective_label.text = "Objective: Sanctuary Portal Unsealed! Reach the Portal!"
			objective_label.modulate = Color(0.3, 1.0, 0.4)
		else:
			objective_label.text = "Objective: Collect " + str(total - count) + " more Golden Relics"

func show_win() -> void:
	win_panel.visible = true

func show_loss() -> void:
	lose_panel.visible = true

func _on_restart() -> void:
	emit_signal("restart_requested")
	get_tree().reload_current_scene()

func _setup_touch_buttons() -> void:
	btn_up.button_down.connect(func(): _set_touch_y(-1.0))
	btn_up.button_up.connect(func(): _set_touch_y(0.0))
	btn_down.button_down.connect(func(): _set_touch_y(1.0))
	btn_down.button_up.connect(func(): _set_touch_y(0.0))
	btn_left.button_down.connect(func(): _set_touch_x(-1.0))
	btn_left.button_up.connect(func(): _set_touch_x(0.0))
	btn_right.button_down.connect(func(): _set_touch_x(1.0))
	btn_right.button_up.connect(func(): _set_touch_x(0.0))
	
	btn_jump.button_down.connect(func():
		var ev = InputEventAction.new()
		ev.action = "jump"
		ev.pressed = true
		Input.parse_input_event(ev)
	)
	btn_jump.button_up.connect(func():
		var ev = InputEventAction.new()
		ev.action = "jump"
		ev.pressed = false
		Input.parse_input_event(ev)
	)

func _set_touch_x(x: float) -> void:
	if player_ref:
		player_ref.touch_input_dir.x = x

func _set_touch_y(y: float) -> void:
	if player_ref:
		player_ref.touch_input_dir.y = y
