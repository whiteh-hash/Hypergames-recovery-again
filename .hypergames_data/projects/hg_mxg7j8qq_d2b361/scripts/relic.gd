extends Area3D

signal collected

@export var rotation_speed: float = 2.0
@export var float_speed: float = 3.0
@export var float_amplitude: float = 0.15

var start_y: float = 0.0
var anim_time: float = 0.0
var is_collected: bool = false

@onready var particles: CPUParticles3D = $Particles

func _ready() -> void:
	start_y = position.y
	body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	if is_collected:
		return
	anim_time += delta
	rotate_y(rotation_speed * delta)
	position.y = start_y + sin(anim_time * float_speed) * float_amplitude

func _on_body_entered(body: Node3D) -> void:
	if is_collected:
		return
	if body.has_method("add_relic"):
		is_collected = true
		body.add_relic()
		emit_signal("collected")
		if particles:
			particles.emitting = true
		queue_free()
