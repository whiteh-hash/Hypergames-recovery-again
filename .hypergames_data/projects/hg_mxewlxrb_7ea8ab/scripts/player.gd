class_name Player
extends CharacterBody2D

signal died
signal reached_goal

@export var speed: float = 300.0
var touch_vector: Vector2 = Vector2.ZERO
var is_active: bool = true

@onready var sprite: Sprite2D = $Sprite2D
@onready var collision_shape: CollisionShape2D = $CollisionShape2D

func _physics_process(_delta: float) -> void:
	if not is_active:
		velocity = Vector2.ZERO
		return
	
	var dir := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if dir == Vector2.ZERO:
		dir = touch_vector
	
	dir = dir.normalized()
	velocity = dir * speed
	
	if dir.x != 0:
		sprite.flip_h = dir.x < 0
		
	move_and_slide()

func die() -> void:
	if not is_active:
		return
	is_active = false
	velocity = Vector2.ZERO
	modulate = Color(1.0, 0.3, 0.3, 0.7)
	died.emit()

func win() -> void:
	if not is_active:
		return
	is_active = false
	velocity = Vector2.ZERO
	modulate = Color(0.4, 1.0, 0.4, 1.0)
	reached_goal.emit()

func reset(start_pos: Vector2) -> void:
	global_position = start_pos
	is_active = true
	touch_vector = Vector2.ZERO
	velocity = Vector2.ZERO
	modulate = Color(1.0, 1.0, 1.0, 1.0)
