extends Area2D

signal game_won()

var is_active: bool = false
@onready var label: Label = $Label
@onready var sprite: Sprite2D = $Sprite2D

func _ready() -> void:
	body_entered.connect(_on_body_entered)
	update_status(0)

func update_status(relic_count: int) -> void:
	if relic_count >= 3:
		is_active = true
		label.text = "PORTAL ABIERTO!"
		label.modulate = Color(1.0, 0.9, 0.3)
		sprite.modulate = Color(1.3, 1.2, 1.0)
	else:
		is_active = false
		label.text = "RELIQUIAS: %d/3" % relic_count
		label.modulate = Color(0.8, 0.8, 0.8)

func _on_body_entered(body: Node2D) -> void:
	if body is Player and is_active:
		game_won.emit()
