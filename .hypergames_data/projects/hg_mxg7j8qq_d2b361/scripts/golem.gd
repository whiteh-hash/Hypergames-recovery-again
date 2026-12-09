extends CharacterBody3D

@export var point_a: Vector3 = Vector3(-8, 0, 0)
@export var point_b: Vector3 = Vector3(8, 0, 0)
@export var speed: float = 2.5
@export var damage: float = 25.0

var target_point: Vector3
var anim_time: float = 0.0

@onready var visual_rig: Node3D = $VisualRig
@onready var left_arm: Node3D = $VisualRig/LeftArm
@onready var right_arm: Node3D = $VisualRig/RightArm
@onready var left_leg: Node3D = $VisualRig/LeftLeg
@onready var right_leg: Node3D = $VisualRig/RightLeg

func _ready() -> void:
	target_point = point_b

func _physics_process(delta: float) -> void:
	var dir = (target_point - global_transform.origin)
	dir.y = 0.0
	
	if dir.length() < 0.6:
		target_point = point_a if target_point == point_b else point_b
		dir = (target_point - global_transform.origin)
		dir.y = 0.0

	var move_dir = dir.normalized()
	velocity.x = move_dir.x * speed
	velocity.z = move_dir.z * speed
	velocity.y = -9.8 * delta

	if move_dir.length() > 0.1:
		var target_angle = atan2(-move_dir.x, -move_dir.z)
		if visual_rig:
			visual_rig.rotation.y = lerp_angle(visual_rig.rotation.y, target_angle, 8.0 * delta)

	move_and_slide()

	for i in range(get_slide_collision_count()):
		var collision = get_slide_collision(i)
		var collider = collision.get_collider()
		if collider and collider.has_method("take_damage"):
			collider.take_damage(damage)

	_animate_golem(delta)

func _animate_golem(delta: float) -> void:
	if not visual_rig:
		return
	anim_time += delta * 4.0
	var swing = sin(anim_time)
	if left_leg and right_leg:
		left_leg.rotation.x = swing * 0.4
		right_leg.rotation.x = -swing * 0.4
	if left_arm and right_arm:
		left_arm.rotation.x = -swing * 0.4
		right_arm.rotation.x = swing * 0.4
