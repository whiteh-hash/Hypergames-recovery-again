extends SceneTree

func _init() -> void:
	print("Starting playtest execution for Alpine Citadel Explorer 3D...")
	await create_timer(0.1).timeout

	var main_scene = load("res://scenes/main.tscn")
	if not main_scene:
		printerr("Failed to load res://scenes/main.tscn")
		quit(1)
		return

	var root_node = root
	var main_node = main_scene.instantiate()
	root_node.add_child(main_node)
	await create_timer(0.2).timeout

	var player = main_node.get_node_or_null("Player")
	if not player:
		printerr("Player node missing from main scene!")
		quit(1)
		return

	if player.health != 100.0:
		printerr("Player initial health expected 100, got: ", player.health)
		quit(1)
		return

	player.take_damage(25.0)
	if player.health != 75.0:
		printerr("Player health expected 75 after damage, got: ", player.health)
		quit(1)
		return

	for i in range(5):
		player.add_relic()

	if player.relics_collected != 5:
		printerr("Player relics collected expected 5, got: ", player.relics_collected)
		quit(1)
		return

	var portal = main_node.get_node_or_null("SanctuaryPortal")
	if not portal or not portal.is_active:
		printerr("SanctuaryPortal expected to be unsealed after 5 relics!")
		quit(1)
		return

	print("Playtest passed with zero errors!")
	quit(0)
