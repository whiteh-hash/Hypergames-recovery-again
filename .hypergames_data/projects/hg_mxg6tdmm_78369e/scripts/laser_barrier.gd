extends Area3D

@export var damage: float = 25.0
@export var oscillate_distance: float = 7.0
@export var move_speed: float = 3.0

var start_x: float = 0.0
var time_accum: float = 0.0

func _ready() -> void:
	start_x = position.x

func _process(delta: float) -> void:
	time_accum += delta * move_speed
	position.x = start_x + sin(time_accum) * oscillate_distance

func _on_body_entered(body: Node3D) -> void:
	if body.has_method("take_damage"):
		body.take_damage(damage)
