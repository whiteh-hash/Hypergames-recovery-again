extends Area3D

@export var time_bonus: float = 3.0
@export var score_bonus: int = 250
@export var rotation_speed: float = 2.5

func _process(delta: float) -> void:
	rotate_y(rotation_speed * delta)
	position.y = 1.4 + sin(Time.get_ticks_msec() * 0.004) * 0.25

func _on_body_entered(body: Node3D) -> void:
	if body.has_method("add_energy"):
		body.add_energy(time_bonus, score_bonus)
		queue_free()
