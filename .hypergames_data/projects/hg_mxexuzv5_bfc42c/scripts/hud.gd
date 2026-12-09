extends CanvasLayer

signal restart_requested()

@onready var hearts_label: Label = $Control/MarginContainer/VBox/HeartsLabel
@onready var relics_label: Label = $Control/MarginContainer/VBox/RelicsLabel
@onready var game_over_panel: PanelContainer = $Control/GameOverPanel
@onready var victory_panel: PanelContainer = $Control/VictoryPanel
@onready var restart_btn: Button = $Control/GameOverPanel/VBox/RestartBtn
@onready var win_restart_btn: Button = $Control/VictoryPanel/VBox/WinRestartBtn

@onready var btn_left: TouchScreenButton = $Control/TouchControls/BtnLeft
@onready var btn_right: TouchScreenButton = $Control/TouchControls/BtnRight
@onready var btn_jump: TouchScreenButton = $Control/TouchControls/BtnJump

func _ready() -> void:
	game_over_panel.visible = false
	victory_panel.visible = false
	restart_btn.pressed.connect(func(): restart_requested.emit())
	win_restart_btn.pressed.connect(func(): restart_requested.emit())

func update_health(hp: int) -> void:
	var hearts := ""
	for i in range(hp):
		hearts += "❤️ "
	if hp <= 0:
		hearts = "💀 SIN VIDA"
	hearts_label.text = "VIDA: " + hearts

func update_relics(count: int) -> void:
	relics_label.text = "RELIQUIAS: %d / 3 ⭐" % count

func show_game_over() -> void:
	game_over_panel.visible = true

func show_victory() -> void:
	victory_panel.visible = true
