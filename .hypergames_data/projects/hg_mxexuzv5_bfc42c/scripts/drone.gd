extends Area2D

@export var patrol_distance: float = 160.0
@export var speed: float = 80.0

var start_x: float = 0.0
var direction: int = 1
var hover_time: float = 0.0

@onready var sprite: Sprite2D = $Sprite2D

func _ready() -> void:
	start_x = global_position.x
	body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	hover_time += delta * 4.0
	global_position.x += direction * speed * delta
	global_position.y += sin(hover_time) * 0.5
	
	if abs(global_position.x - start_x) > patrol_distance:
		direction *= -1
		sprite.flip_h = (direction < 0)

func _on_body_entered(body: Node2D) -> void:
	if body is Player:
		body.take_damage(1)
