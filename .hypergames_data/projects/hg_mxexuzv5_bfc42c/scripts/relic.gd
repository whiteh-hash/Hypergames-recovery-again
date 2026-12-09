extends Area2D

signal collected()

var hover_time: float = 0.0
@onready var sprite: Sprite2D = $Sprite2D
@onready var particles: CPUParticles2D = $CPUParticles2D

func _ready() -> void:
	body_entered.connect(_on_body_entered)

func _process(delta: float) -> void:
	hover_time += delta * 3.0
	sprite.position.y = sin(hover_time) * 4.0
	sprite.rotation = sin(hover_time * 0.5) * 0.15

func _on_body_entered(body: Node2D) -> void:
	if body is Player:
		body.add_relic()
		collected.emit()
		queue_free()
