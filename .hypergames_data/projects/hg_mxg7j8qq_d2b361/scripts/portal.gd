extends Area3D

signal portal_entered

var is_active: bool = false

@onready var light: OmniLight3D = $OmniLight3D
@onready var portal_mesh: MeshInstance3D = $PortalMesh

func _ready() -> void:
	body_entered.connect(_on_body_entered)
	set_active(false)

func set_active(active: bool) -> void:
	is_active = active
	if light:
		light.visible = active
		light.light_energy = 2.5 if active else 0.0
	if portal_mesh:
		portal_mesh.visible = active

func _on_body_entered(body: Node3D) -> void:
	if is_active and body.is_in_group("player"):
		emit_signal("portal_entered")
