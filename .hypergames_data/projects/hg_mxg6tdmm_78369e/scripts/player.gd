extends CharacterBody3D

signal shield_changed(current_shield, max_shield)
signal core_collected(time_bonus, score_bonus)
signal hit_obstacle(damage)
signal goal_reached

@export var base_speed: float = 38.0
@export var boost_speed: float = 58.0
@export var steer_speed: float = 16.0
@export var max_lane_x: float = 11.5
@export var max_shield: float = 100.0

var current_shield: float = 100.0
var is_boosting: bool = false
var input_steer: float = 0.0
var is_active: bool = true

@onready var visual_rig: Node3D = $VisualRig
@onready var left_wing: Node3D = $VisualRig/LeftVectorWing
@onready var right_wing: Node3D = $VisualRig/RightVectorWing
@onready var exhaust_left: Node3D = $VisualRig/LeftExhaust
@onready var exhaust_right: Node3D = $VisualRig/RightExhaust
@onready var trail_particles: CPUParticles3D = $VisualRig/TrailParticles

var time_passed: float = 0.0

func _ready() -> void:
	current_shield = max_shield
	emit_signal("shield_changed", current_shield, max_shield)

func _physics_process(delta: float) -> void:
	if not is_active:
		velocity = Vector3.ZERO
		return

	time_passed += delta
	_handle_input()
	
	var target_speed = boost_speed if is_boosting else base_speed
	velocity.z = -target_speed
	velocity.x = input_steer * steer_speed
	velocity.y = 0.0
	
	move_and_slide()
	
	global_position.x = clamp(global_position.x, -max_lane_x, max_lane_x)
	global_position.y = 1.2
	
	_animate_rig(delta)

func _handle_input() -> void:
	input_steer = 0.0
	if Input.is_action_pressed("move_left") or Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		input_steer -= 1.0
	if Input.is_action_pressed("move_right") or Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		input_steer += 1.0
		
	is_boosting = Input.is_action_pressed("boost") or Input.is_key_pressed(KEY_SPACE) or Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP)

func _animate_rig(delta: float) -> void:
	if not visual_rig:
		return
		
	var target_roll = -input_steer * 0.35
	visual_rig.rotation.z = lerp(visual_rig.rotation.z, target_roll, delta * 10.0)
	
	var bob_y = sin(time_passed * 6.0) * 0.08
	visual_rig.position.y = bob_y
	
	if left_wing and right_wing:
		var wing_angle = -input_steer * 0.2 + (0.1 if is_boosting else 0.0)
		left_wing.rotation.z = lerp(left_wing.rotation.z, wing_angle, delta * 8.0)
		right_wing.rotation.z = lerp(right_wing.rotation.z, -wing_angle, delta * 8.0)
		
	if exhaust_left and exhaust_right:
		var target_scale = Vector3(1.4, 1.4, 2.2) if is_boosting else Vector3(1.0, 1.0, 1.0)
		exhaust_left.scale = exhaust_left.scale.lerp(target_scale, delta * 12.0)
		exhaust_right.scale = exhaust_right.scale.lerp(target_scale, delta * 12.0)
		
	if trail_particles:
		trail_particles.emitting = is_active

func take_damage(amount: float) -> void:
	if not is_active:
		return
	current_shield = max(0.0, current_shield - amount)
	emit_signal("shield_changed", current_shield, max_shield)
	emit_signal("hit_obstacle", amount)
	
	if visual_rig:
		visual_rig.position.z += 0.4
		
	if current_shield <= 0.0:
		is_active = false

func add_energy(time_bonus: float, score_bonus: int) -> void:
	emit_signal("core_collected", time_bonus, score_bonus)

func reach_goal() -> void:
	is_active = false
	emit_signal("goal_reached")
