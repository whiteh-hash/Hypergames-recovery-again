extends SceneTree

func _initialize() -> void:
	print("=== STARTING PLAYTEST SUITE ===")
	await process_frame
	
	var main_scene := load("res://scenes/main.tscn")
	if not main_scene:
		printerr("FAIL: Unable to load res://scenes/main.tscn")
		quit(1)
		return
	
	var main_instance: Node2D = main_scene.instantiate()
	root.add_child(main_instance)
	await process_frame
	
	# Verify Player and Rig Structure
	var player: Player = main_instance.get_node_or_null("Player")
	if not player:
		printerr("FAIL: Player node missing from Main scene")
		quit(1)
		return
	
	var rig := player.get_node_or_null("VisualRig")
	if not rig or not rig.has_node("Head") or not rig.has_node("Torso") or not rig.has_node("FrontArm"):
		printerr("FAIL: Player articulated VisualRig hierarchy incomplete")
		quit(1)
		return
	print("PASS: Articulated Player Rig verified.")
	
	# Test Relic Collection Mechanic
	assert(player.relics == 0, "Initial relics count should be 0")
	player.add_relic()
	player.add_relic()
	player.add_relic()
	assert(player.relics == 3, "Relics count should be 3")
	print("PASS: Relic collection counter verified.")
	
	# Test Damage and Invulnerability
	assert(player.health == 3, "Initial health should be 3")
	player.take_damage(1)
	assert(player.health == 2, "Health should be 2 after 1 hit")
	print("PASS: Damage reduction verified.")
	
	# Test Win Condition Activation
	var portal: Area2D = main_instance.get_node_or_null("Portal")
	if not portal:
		printerr("FAIL: Portal node missing")
		quit(1)
		return
	portal.update_status(player.relics)
	assert(portal.is_active == true, "Portal should be activated with 3 relics")
	print("PASS: Portal activation on 3 relics verified.")
	
	# Test Loss Condition on Abyss Fall / Death
	player.die()
	assert(player.is_dead == true, "Player should be dead after die() call")
	print("PASS: Death condition verified.")
	
	print("=== ALL PLAYTEST SUITE CHECKS PASSED ===")
	quit(0)
