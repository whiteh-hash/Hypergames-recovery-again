extends CharacterBody3D

signal health_changed(current_hp, max_hp)
signal crystal_collected(total_collected)
signal died()

@export var max_health: int = 100
@export var current_health: int = 100
@export var speed: float = 7.0
@export var jump_impulse: float = 8.5
@export var gravity: float = 22.0

var jumps_left: int = 2
var crystals_collected: int = 0
var anim_timer: float = 0.0

@onready var visual_rig: Node3D = $VisualRig
@onready var left_arm: Node3D = $VisualRig/LeftArm
@onready var right_arm: Node3D = $VisualRig/RightArm
@onready var left_leg: Node3D = $VisualRig/LeftLeg
@onready var right_leg: Node3D = $VisualRig/RightLeg
@onready var torso: Node3D = $VisualRig/Torso
@onready var thruster_particles: CPUParticles3D = $ThrusterParticles

func _ready() -> void:
	emit_signal("health_changed", current_health, max_health)

func _physics_process(delta: float) -> void:
	if current_health <= 0:
		return

	if global_position.y < -12.0:
		take_damage(100)
		return

	if not is_on_floor():
		velocity.y -= gravity * delta
	else:
		jumps_left = 2

	if Input.is_action_just_pressed("jump") and jumps_left > 0:
		velocity.y = jump_impulse
		jumps_left -= 1
		if thruster_particles:
			thruster_particles.restart()
			thruster_particles.emitting = true

	var input_dir := Input.get_vector("move_left", "move_right", "move_forward", "move_backward")
	var move_dir := Vector3(input_dir.x, 0.0, input_dir.y).normalized()

	if move_dir.length() > 0.1:
		velocity.x = move_dir.x * speed
		velocity.z = move_dir.z * speed
		var target_angle = atan2(-move_dir.x, -move_dir.z)
		visual_rig.rotation.y = lerp_angle(visual_rig.rotation.y, target_angle, delta * 12.0)
	else:
		velocity.x = move_toward(velocity.x, 0.0, speed * delta * 8.0)
		velocity.z = move_toward(velocity.z, 0.0, speed * delta * 8.0)

	move_and_slide()
	_animate_rig(delta)

func _animate_rig(delta: float) -> void:
	if visual_rig == null:
		return
	anim_timer += delta * 10.0
	var horizontal_speed = Vector3(velocity.x, 0, velocity.z).length()

	if not is_on_floor():
		if left_leg and right_leg:
			left_leg.rotation.x = 0.4
			right_leg.rotation.x = -0.4
		if left_arm and right_arm:
			left_arm.rotation.x = -0.6
			right_arm.rotation.x = -0.6
		if torso:
			torso.position.y = 0.05
	elif horizontal_speed > 0.5:
		var swing = sin(anim_timer) * 0.75
		if left_arm and right_arm:
			left_arm.rotation.x = -swing
			right_arm.rotation.x = swing
		if left_leg and right_leg:
			left_leg.rotation.x = swing
			right_leg.rotation.x = -swing
		if torso:
			torso.position.y = sin(anim_timer * 2.0) * 0.04
	else:
		var breathe = sin(anim_timer * 0.4) * 0.08
		if left_arm and right_arm:
			left_arm.rotation.x = breathe
			right_arm.rotation.x = -breathe
		if left_leg and right_leg:
			left_leg.rotation.x = 0.0
			right_leg.rotation.x = 0.0
		if torso:
			torso.position.y = breathe * 0.2

func take_damage(amount: int) -> void:
	if current_health <= 0:
		return
	current_health = max(0, current_health - amount)
	emit_signal("health_changed", current_health, max_health)
	if current_health <= 0:
		emit_signal("died")

func add_crystal() -> void:
	crystals_collected += 1
	emit_signal("crystal_collected", crystals_collected)
