extends SceneTree

func _init() -> void:
	print("--- PLAYTEST STARTED ---")
	var main_scene = load("res://scenes/main.tscn")
	if main_scene == null:
		print("FAIL: Could not load res://scenes/main.tscn")
		quit(1)
		return

	var instance = main_scene.instantiate()
	root.add_child(instance)

	var player = instance.get_node_or_null("Player")
	if player == null:
		print("FAIL: Player node missing in main scene")
		quit(1)
		return

	var env = instance.get_node_or_null("WorldEnvironment")
	if env == null:
		print("FAIL: WorldEnvironment node missing in main scene")
		quit(1)
		return

	var portal = instance.get_node_or_null("Portal")
	if portal == null:
		print("FAIL: Portal node missing in main scene")
		quit(1)
		return

	# Test Crystal Collection Logic
	player.add_crystal()
	if player.crystals_collected != 1:
		print("FAIL: Crystal collection count did not increment properly")
		quit(1)
		return

	# Test Health & Damage Logic
	var init_hp = player.current_health
	player.take_damage(20)
	if player.current_health != init_hp - 20:
		print("FAIL: Take damage calculation error")
		quit(1)
		return

	print("--- PLAYTEST PASSED ---")
	quit(0)
