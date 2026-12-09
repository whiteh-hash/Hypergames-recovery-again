extends CanvasLayer

signal restart_requested()

@onready var health_bar: ProgressBar = $MarginContainer/VBoxContainer/TopBar/HealthBar
@onready var crystals_label: Label = $MarginContainer/VBoxContainer/TopBar/CrystalsLabel
@onready var victory_panel: PanelContainer = $VictoryPanel
@onready var game_over_panel: PanelContainer = $GameOverPanel

@onready var btn_up: Button = $TouchControls/BtnUp
@onready var btn_down: Button = $TouchControls/BtnDown
@onready var btn_left: Button = $TouchControls/BtnLeft
@onready var btn_right: Button = $TouchControls/BtnRight
@onready var btn_jump: Button = $TouchControls/BtnJump

func _ready() -> void:
	if victory_panel:
		victory_panel.hide()
	if game_over_panel:
		game_over_panel.hide()

	_bind_touch_button(btn_up, "move_forward")
	_bind_touch_button(btn_down, "move_backward")
	_bind_touch_button(btn_left, "move_left")
	_bind_touch_button(btn_right, "move_right")
	_bind_touch_button(btn_jump, "jump")

func _bind_touch_button(btn: Button, action_name: String) -> void:
	if btn == null:
		return
	btn.button_down.connect(func(): Input.action_press(action_name))
	btn.button_up.connect(func(): Input.action_release(action_name))

func update_health(current: int, max_hp: int) -> void:
	if health_bar:
		health_bar.max_value = max_hp
		health_bar.value = current

func update_crystals(total: int, target: int = 5) -> void:
	if crystals_label:
		crystals_label.text = "CRISTALES: " + str(total) + " / " + str(target)

func show_victory() -> void:
	if victory_panel:
		victory_panel.show()

func show_game_over() -> void:
	if game_over_panel:
		game_over_panel.show()

func _on_restart_button_pressed() -> void:
	emit_signal("restart_requested")
