class_name Obstacle
extends Area2D

@export var move_distance: float = 120.0
@export var move_speed: float = 2.0
@export var move_vertical: bool = true

var start_pos: Vector2
var time_passed: float = 0.0

func _ready() -> void:
	start_pos = position
	body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	time_passed += delta * move_speed
	var offset = sin(time_passed) * move_distance
	if move_vertical:
		position.y = start_pos.y + offset
	else:
		position.x = start_pos.x + offset

func _on_body_entered(body: Node2D) -> void:
	if body is Player:
		body.die()
