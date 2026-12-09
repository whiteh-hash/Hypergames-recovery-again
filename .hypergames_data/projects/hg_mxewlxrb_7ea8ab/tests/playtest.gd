extends SceneTree

func _init() -> void:
	print("--- Iniciando Playtest de Obstacle Dash 2D ---")
	var main_scene = load("res://scenes/main.tscn")
	if main_scene == null:
		print("FAIL: No se pudo cargar res://scenes/main.tscn")
		quit(1)
		return
	
	var instance = main_scene.instantiate()
	root.add_child(instance)
	
	await create_timer(0.1).timeout
	
	assert(instance != null, "La instancia principal no debe ser nula")
	assert(instance.has_node("Player"), "Falta el nodo Player en main.tscn")
	assert(instance.has_node("HUD"), "Falta el nodo HUD en main.tscn")
	assert(instance.has_node("Goal"), "Falta el nodo Goal en main.tscn")
	
	var player = instance.get_node("Player") as Player
	assert(player != null, "El nodo Player no es del tipo esperado")
	assert(player.is_active == true, "El jugador debe iniciar activo")
	
	# Prueba de simulación de muerte
	player.die()
	assert(player.is_active == false, "El jugador no quedó inactivo al morir")
	assert(instance.game_state == "LOST", "El estado de juego debió cambiar a LOST")
	
	# Prueba de reinicio
	instance.restart_game()
	assert(player.is_active == true, "El jugador debe estar activo tras reiniciar")
	assert(instance.game_state == "PLAYING", "El estado de juego debe ser PLAYING tras reiniciar")
	
	print("--- PLAYTEST COMPLETADO CON ÉXITO ---")
	quit(0)
