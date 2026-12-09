extends Area3D

signal player_won()

@export var required_crystals: int = 5
var is_active: bool = false
@onready var portal_mesh: MeshInstance3D = $PortalMesh
@onready var light: OmniLight3D = $OmniLight3D

func _ready() -> void:
	body_entered.connect(_on_body_entered)
	_update_visuals()

func on_crystal_collected(total: int) -> void:
	if total >= required_crystals:
		is_active = true
		_update_visuals()

func _update_visuals() -> void:
	if light:
		light.light_energy = 4.0 if is_active else 0.5
		light.light_color = Color(0.0, 0.94, 1.0) if is_active else Color(0.3, 0.3, 0.4)

func _on_body_entered(body: Node3D) -> void:
	if body.is_in_group("player") and is_active:
		emit_signal("player_won")
