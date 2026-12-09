extends Node3D

@onready var light: OmniLight3D = $OmniLight3D
var time_passed: float = 0.0

func _ready() -> void:
	time_passed = randf() * 100.0

func _process(delta: float) -> void:
	if light:
		time_passed += delta * 12.0
		light.light_energy = 1.2 + sin(time_passed) * 0.3 + cos(time_passed * 2.3) * 0.15
