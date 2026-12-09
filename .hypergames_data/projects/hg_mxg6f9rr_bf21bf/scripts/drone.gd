extends Node3D

@export var move_distance: float = 6.0
@export var speed: float = 2.5
@export var damage: int = 25

var start_pos: Vector3
var time_passed: float = 0.0

@onready var hit_area: Area3D = $HitArea
@onready var body_mesh: MeshInstance3D = $DroneBody

func _ready() -> void:
	start_pos = global_position
	if hit_area:
		hit_area.body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	time_passed += delta * speed
	var offset = sin(time_passed) * move_distance
	global_position = start_pos + Vector3(offset, sin(time_passed * 2.0) * 0.5, 0.0)
	if body_mesh:
		body_mesh.rotation.y += delta * 3.0

func _on_body_entered(body: Node3D) -> void:
	if body.has_method("take_damage"):
		body.take_damage(damage)
