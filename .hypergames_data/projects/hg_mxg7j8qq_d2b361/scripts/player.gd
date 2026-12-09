extends CharacterBody3D

signal health_changed(new_health: float, max_health: float)
signal relic_collected(count: int, total: int)
signal player_died

@export var speed: float = 7.0
@export var jump_velocity: float = 7.5
@export var max_health: float = 100.0

var health: float = 100.0
var relics_collected: int = 0
var total_relics: int = 5
var gravity: float = ProjectSettings.get_setting("physics/3d/default_gravity", 19.6)
var invulnerable: bool = false
var invuln_timer: float = 0.0
var anim_time: float = 0.0
var touch_input_dir: Vector2 = Vector2.ZERO

@onready var visual_rig: Node3D = $VisualRig
@onready var head: Node3D = $VisualRig/Head
@onready var torso: Node3D = $VisualRig/Torso
@onready var left_arm: Node3D = $VisualRig/LeftArm
@onready var right_arm: Node3D = $VisualRig/RightArm
@onready var left_leg: Node3D = $VisualRig/LeftLeg
@onready var right_leg: Node3D = $VisualRig/RightLeg
@onready var dust_particles: CPUParticles3D = $DustParticles

func _ready() -> void:
	health = max_health
	emit_signal("health_changed", health, max_health)

func _physics_process(delta: float) -> void:
	if invulnerable:
		invuln_timer -= delta
		if invuln_timer <= 0.0:
			invulnerable = false
			if visual_rig:
				visual_rig.visible = true
		else:
			if visual_rig:
				visual_rig.visible = (fmod(invuln_timer, 0.16) > 0.08)

	if not is_on_floor():
		velocity.y -= gravity * delta

	if Input.is_action_just_pressed("jump") and is_on_floor():
		velocity.y = jump_velocity

	var input_dir: Vector2 = Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
	if touch_input_dir != Vector2.ZERO:
		input_dir = touch_input_dir

	var camera_node = get_viewport().get_camera_3d()
	var move_dir: Vector3 = Vector3.ZERO

	if camera_node:
		var cam_forward = -camera_node.global_transform.basis.z
		cam_forward.y = 0.0
		cam_forward = cam_forward.normalized()
		var cam_right = camera_node.global_transform.basis.x
		cam_right.y = 0.0
		cam_right = cam_right.normalized()
		move_dir = (cam_right * input_dir.x + cam_forward * input_dir.y).normalized()
	else:
		move_dir = Vector3(input_dir.x, 0.0, input_dir.y).normalized()

	if move_dir.length() > 0.1:
		velocity.x = move_dir.x * speed
		velocity.z = move_dir.z * speed
		var target_angle = atan2(-move_dir.x, -move_dir.z)
		if visual_rig:
			visual_rig.rotation.y = lerp_angle(visual_rig.rotation.y, target_angle, 12.0 * delta)
		if dust_particles and is_on_floor():
			dust_particles.emitting = true
	else:
		velocity.x = move_toward(velocity.x, 0, speed * delta * 8.0)
		velocity.z = move_toward(velocity.z, 0, speed * delta * 8.0)
		if dust_particles:
			dust_particles.emitting = false

	if global_transform.origin.y < -15.0:
		take_damage(100.0)

	move_and_slide()
	_animate_rig(delta)

func _animate_rig(delta: float) -> void:
	if not visual_rig:
		return
	
	anim_time += delta * 10.0
	var horizontal_speed = Vector3(velocity.x, 0, velocity.z).length()

	if not is_on_floor():
		if left_leg and right_leg:
			left_leg.rotation.x = deg_to_rad(30.0)
			right_leg.rotation.x = deg_to_rad(-20.0)
		if left_arm and right_arm:
			left_arm.rotation.x = deg_to_rad(-45.0)
			right_arm.rotation.x = deg_to_rad(-45.0)
		if torso:
			torso.position.y = 0.75
	elif horizontal_speed > 0.5:
		var stride = sin(anim_time * horizontal_speed * 0.8)
		if left_leg and right_leg:
			left_leg.rotation.x = stride * 0.6
			right_leg.rotation.x = -stride * 0.6
		if left_arm and right_arm:
			left_arm.rotation.x = -stride * 0.5
			right_arm.rotation.x = stride * 0.5
		if torso:
			torso.position.y = 0.7 + abs(sin(anim_time * horizontal_speed * 1.6)) * 0.05
		if head:
			head.rotation.z = sin(anim_time * horizontal_speed * 0.8) * 0.05
	else:
		var breathe = sin(anim_time * 0.3)
		if left_leg and right_leg:
			left_leg.rotation.x = lerp(left_leg.rotation.x, 0.0, 10.0 * delta)
			right_leg.rotation.x = lerp(right_leg.rotation.x, 0.0, 10.0 * delta)
		if left_arm and right_arm:
			left_arm.rotation.x = lerp(left_arm.rotation.x, 0.0, 10.0 * delta)
			right_arm.rotation.x = lerp(right_arm.rotation.x, 0.0, 10.0 * delta)
		if torso:
			torso.position.y = 0.7 + breathe * 0.02
		if head:
			head.position.y = 1.25 + breathe * 0.01

func take_damage(amount: float) -> void:
	if invulnerable or health <= 0:
		return
	health = max(0.0, health - amount)
	invulnerable = true
	invuln_timer = 1.2
	emit_signal("health_changed", health, max_health)
	if health <= 0:
		emit_signal("player_died")

func add_relic() -> void:
	relics_collected += 1
	emit_signal("relic_collected", relics_collected, total_relics)
