extends SceneTree

func _initialize() -> void:
	print("Starting automated playtest for Synthwave Overdrive Speeder...")
	var main_scene_res = load("res://scenes/main.tscn")
	if not main_scene_res:
		printerr("FAIL: Could not load main scene!")
		quit(1)
		return

	var main_scene = main_scene_res.instantiate()
	root.add_child(main_scene)

	var player = main_scene.get_node_or_null("Player")
	if not player:
		printerr("FAIL: Player node not found!")
		quit(1)
		return

	var camera = main_scene.find_child("Camera3D", true, false)
	if not camera:
		printerr("FAIL: Camera3D node not found!")
		quit(1)
		return

	var light = main_scene.find_child("SunLight", true, false)
	if not light:
		printerr("FAIL: Light node not found!")
		quit(1)
		return

	print("Scene structure verified successfully.")

	if player.has_method("_physics_process"):
		player._physics_process(0.016)

	if player.has_method("add_energy"):
		player.add_energy(3.0, 100)

	if player.has_method("take_damage"):
		player.take_damage(10.0)

	print("Playtest passed successfully!")
	quit(0)
