shader_type spatial;
render_mode blend_add, depth_draw_opaque, cull_disabled;

uniform vec4 portal_color : source_color = vec4(0.0, 0.94, 1.0, 1.0);
uniform vec4 core_color : source_color = vec4(1.0, 0.2, 0.8, 1.0);
uniform float speed : hint_range(0.1, 5.0) = 2.0;

void vertex() {
	float wave = sin(TIME * speed + VERTEX.y * 4.0) * 0.08;
	VERTEX += NORMAL * wave;
}

void fragment() {
	float pulse = 0.5 + 0.5 * sin(TIME * speed * 2.5 + UV.y * 12.0);
	vec4 col = mix(portal_color, core_color, pulse);
	ALBEDO = col.rgb;
	EMISSION = col.rgb * (3.0 + pulse * 2.0);
	ALPHA = 0.85;
}
