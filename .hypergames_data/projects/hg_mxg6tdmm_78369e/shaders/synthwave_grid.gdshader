shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform vec4 base_color : source_color = vec4(0.04, 0.01, 0.08, 1.0);
uniform vec4 grid_color : source_color = vec4(0.0, 0.95, 1.0, 1.0);
uniform float grid_scale : hint_range(1.0, 100.0) = 30.0;
uniform float line_thickness : hint_range(0.001, 0.2) = 0.03;

void fragment() {
	vec2 uv = UV * grid_scale;
	vec2 grid = abs(fract(uv - 0.5) - 0.5);
	vec2 line = step(vec2(line_thickness), grid);
	float grid_pattern = 1.0 - (line.x * line.y);
	
	ALBEDO = mix(base_color.rgb, grid_color.rgb, grid_pattern * 0.3);
	EMISSION = grid_color.rgb * (grid_pattern * 2.5);
	METALLIC = 0.8;
	ROUGHNESS = 0.2;
}
