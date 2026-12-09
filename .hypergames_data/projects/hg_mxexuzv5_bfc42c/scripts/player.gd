extends CharacterBody2D

class_name Player

signal health_changed(new_health: int)
signal relic_collected(count: int)
signal died()

@export var speed: float = 240.0
@export var jump_velocity: float = -480.0
@export var gravity: float = 1200.0

var max_health: int = 3
var health: int = 3
var relics: int = 0
var is_invulnerable: bool = false
var is_dead: bool = false

@onready var visual_rig: Node2D = $VisualRig
@onready var front_leg: Sprite2D = $VisualRig/FrontLeg
@onready var back_leg: Sprite2D = $VisualRig/BackLeg
@onready var front_arm: Sprite2D = $VisualRig/FrontArm
@onready var back_arm: Sprite2D = $VisualRig/BackArm
@onready var torso: Sprite2D = $VisualRig/Torso
@onready var head: Sprite2D = $VisualRig/Head
@onready var dust_particles: CPUParticles2D = $DustParticles

var anim_time: float = 0.0

func _physics_process(delta: float) -> void:
	if is_dead:
		return
	
	# Apply Gravity
	if not is_on_floor():
		velocity.y += gravity * delta
	
	# Handle Jump
	if Input.is_action_just_pressed("jump") and is_on_floor():
		velocity.y = jump_velocity
		dust_particles.restart()
		dust_particles.emitting = true
	
	# Horizontal movement
	var direction := Input.get_axis("move_left", "move_right")
	if direction != 0:
		velocity.x = direction * speed
		visual_rig.scale.x = 1.0 if direction > 0 else -1.0
	else:
		velocity.x = move_toward(velocity.x, 0, speed * 8.0 * delta)
	
	move_and_slide()
	_animate_rig(delta)
	
	# Fall into abyss check
	if global_position.y > 800:
		die()

func _animate_rig(delta: float) -> void:
	anim_time += delta * 12.0
	
	if not is_on_floor():
		# Jump / Fall pose
		visual_rig.scale.y = move_toward(visual_rig.scale.y, 1.15 if velocity.y < 0 else 0.9, delta * 4.0)
		front_leg.rotation = 0.4
		back_leg.rotation = -0.4
		front_arm.rotation = -0.6
		back_arm.rotation = 0.3
		head.position.y = -22.0
	elif abs(velocity.x) > 10.0:
		# Running stride animation
		visual_rig.scale.y = 1.0 + sin(anim_time * 2.0) * 0.05
		front_leg.rotation = sin(anim_time) * 0.6
		back_leg.rotation = -sin(anim_time) * 0.6
		front_arm.rotation = -sin(anim_time) * 0.4
		back_arm.rotation = sin(anim_time) * 0.4
		head.position.y = -24.0 + sin(anim_time * 2.0) * 1.5
		if not dust_particles.emitting:
			dust_particles.emitting = true
	else:
		# Idle breathing
		visual_rig.scale.y = 1.0 + sin(anim_time * 0.3) * 0.02
		front_leg.rotation = move_toward(front_leg.rotation, 0.0, delta * 8.0)
		back_leg.rotation = move_toward(back_leg.rotation, 0.0, delta * 8.0)
		front_arm.rotation = move_toward(front_arm.rotation, 0.0, delta * 8.0)
		back_arm.rotation = move_toward(back_arm.rotation, 0.0, delta * 8.0)
		head.position.y = -24.0 + sin(anim_time * 0.3) * 1.0
		dust_particles.emitting = false

func take_damage(amount: int) -> void:
	if is_invulnerable or is_dead:
		return
	
	health -= amount
	health_changed.emit(health)
	
	if health <= 0:
		die()
	else:
		is_invulnerable = true
		velocity.y = -250.0
		# Flash effect
		var tween := create_tween()
		tween.tween_property(visual_rig, "modulate", Color(1, 0.3, 0.3, 0.5), 0.15)
		tween.tween_property(visual_rig, "modulate", Color.WHITE, 0.15)
		tween.set_loops(3)
		await tween.finished
		is_invulnerable = false

func add_relic() -> void:
	relics += 1
	relic_collected.emit(relics)

func die() -> void:
	if is_dead:
		return
	is_dead = true
	health = 0
	health_changed.emit(0)
	died.emit()
