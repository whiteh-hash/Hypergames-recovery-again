extends Area3D

@export var rotation_speed: float = 2.5
@onready var crystal_mesh: MeshInstance3D = $CrystalMesh
@onready var light: OmniLight3D = $OmniLight3D

func _ready() -> void:
	body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	if crystal_mesh:
		crystal_mesh.rotation.y += delta * rotation_speed
		crystal_mesh.position.y = sin(Time.get_ticks_msec() * 0.003) * 0.15

func _on_body_entered(body: Node3D) -> void:
	if body.has_method("add_crystal"):
		body.add_crystal()
		queue_free()
