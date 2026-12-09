extends Area3D

func _on_body_entered(body: Node3D) -> void:
	if body.has_method("reach_goal"):
		body.reach_goal()
